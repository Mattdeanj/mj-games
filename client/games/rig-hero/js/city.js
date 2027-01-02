import { Buf, STYLE_ROOF, slim, weld, weldRuns } from "./city-buf.js";
import { Pedestrians } from "./people-high.js";
import { Streets } from "./buildings-high.js";
import { streetSigns } from "./signs.js";
// A city to drive round: its buildings, kerbs and pavements, street markings, trees, lamps, traffic lights and tram
// rails, drawn from city.json (tools/rig-hero/city.py writes it from OpenStreetMap and Overture Maps), and what makes
// the buildings, trunks and posts solid. The streets themselves are the ground: `world.coarse(x, z)` is the street
// level anywhere in town, the blocks stand a kerb above it, and everything here is set on those heights.
import { roofOf } from "./roofs.js";
import { cityLine } from "./city-line.js";
import { ROUND } from "./physics.js";
import * as THREE from "../vendor/three.module.min.js";
import { London } from "./city-lon.js";
import { NewYork } from "./city-ny.js";
import { CityMap } from "./city-map.js";
import { cityTrees, LEAVES_OF, scannedTrees } from "./scenery.js";
import { Traffic } from "./city-traffic.js";
import { LosAngeles } from "./city-la.js";
import { Paris, lean } from "./city-paris.js";
import { Moving, Parked, carPaint } from "./city-cars.js";
import { CityEdge, grow } from "./city-edge.js";

const WALL_BOUNCE = 0.12, WALL_RUB = 0.35;      // what a rig gets back from a wall, a post or a car, and how hard it scrapes along it
const SLIM = 0.8;                    // how much of its width a rig needs in a gap that has it by both sides (Boston has an alley 3 m wide on its route)
const BEHIND = 0.45;                 // m behind a wall's face that still counts as being in it: less than a garden wall is thick, or its far face would catch a rig that passes on this side
const CELL = 16;                      // m, the grid the solid things are found through
const KEY = (cx, cz) => (cx + 32768) * 65536 + (cz + 32768);
const KERB_Y = 0.17;                  // how high the pavement is drawn above the street
const WALK_CELL = 8;                  // m, the grid the pavement triangles are found through
// Does a triangle reach into the square at (x, z), side s? False only when one of its edges has the whole square outside it.
function triInCell(ax, az, bx, bz, cx, cz, x, z, s) {
  const w = (bx - ax) * (cz - az) - (bz - az) * (cx - ax) < 0 ? -1 : 1;
  for (let e = 0; e < 3; e++) { const px = e === 0 ? ax : e === 1 ? bx : cx, pz = e === 0 ? az : e === 1 ? bz : cz, ex = (e === 0 ? bx : e === 1 ? cx : ax) - px, ez = (e === 0 ? bz : e === 1 ? cz : az) - pz; let out = true;
    for (let c = 0; c < 4 && out; c++) if (w * (ex * (z + (c >> 1) * s - pz) - ez * (x + (c & 1) * s - px)) >= 0) out = false;
    if (out) return false; }
  return true;
}
// Wall colours by kind of building (linear): glass tower, office block, brick, car park, house, stone, big hall
const TINT = [
  [[0.16, 0.24, 0.32], [0.10, 0.17, 0.20], [0.22, 0.26, 0.28], [0.06, 0.09, 0.12], [0.20, 0.18, 0.13], [0.12, 0.20, 0.18]],
  [[0.50, 0.47, 0.42], [0.36, 0.34, 0.31], [0.58, 0.52, 0.40], [0.28, 0.26, 0.25], [0.46, 0.36, 0.27], [0.62, 0.60, 0.56]],
  [[0.26, 0.07, 0.05], [0.33, 0.12, 0.07], [0.45, 0.31, 0.18], [0.18, 0.06, 0.05], [0.52, 0.46, 0.36], [0.22, 0.14, 0.10], [0.30, 0.09, 0.06]],
  [[0.46, 0.45, 0.42], [0.36, 0.35, 0.32]],
  [[0.62, 0.59, 0.50], [0.34, 0.40, 0.44], [0.46, 0.36, 0.22], [0.28, 0.11, 0.07], [0.68, 0.66, 0.58], [0.22, 0.28, 0.22], [0.50, 0.50, 0.48]],
  [[0.66, 0.65, 0.61]],
  [[0.40, 0.40, 0.38], [0.30, 0.33, 0.36], [0.50, 0.45, 0.36]]
];
// ... and in a sunny stucco town (Los Angeles): cream, sand, peach and white, brick only now and then
const SUNNY = { 1: [[0.52, 0.43, 0.29], [0.62, 0.57, 0.48], [0.42, 0.29, 0.18], [0.54, 0.35, 0.23], [0.34, 0.30, 0.25], [0.60, 0.48, 0.31], [0.44, 0.22, 0.13], [0.36, 0.42, 0.40]], 2: [[0.36, 0.17, 0.10], [0.52, 0.36, 0.24], [0.30, 0.11, 0.07], [0.48, 0.30, 0.17]], 4: [[0.60, 0.53, 0.40], [0.58, 0.40, 0.25], [0.52, 0.29, 0.18], [0.66, 0.62, 0.54], [0.44, 0.48, 0.38], [0.58, 0.43, 0.32]], 5: [[0.64, 0.59, 0.49]], 6: [[0.50, 0.45, 0.36], [0.36, 0.34, 0.30], [0.58, 0.52, 0.42]] };
const TILES = [[0.36, 0.13, 0.07], [0.42, 0.17, 0.09], [0.24, 0.20, 0.17], [0.33, 0.15, 0.09]];      // clay roof tiles
const ROOF = [[0.20, 0.20, 0.21], [0.30, 0.30, 0.29], [0.14, 0.14, 0.15], [0.36, 0.34, 0.31]];
const SHINGLE = [[0.11, 0.10, 0.10], [0.17, 0.13, 0.10], [0.20, 0.20, 0.21], [0.24, 0.12, 0.09]];
// A line cut into pieces about 2.4 m long (the barriers where a city's streets end)
const inPieces = p => { const o = [p[0], p[1]]; for (let i = 2; i < p.length; i += 2) { const n = Math.max(1, Math.round(Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]) / 24)); for (let k = 1; k <= n; k++) o.push(p[i - 2] + (p[i] - p[i - 2]) * k / n, p[i - 1] + (p[i + 1] - p[i - 1]) * k / n); } return o; };

// Walls whose windows are worked out in the shader from metres along the wall and up it, so they stay sharp near
// and settle to an even tone far off. aSt: kind of building, a number of its own, 1 where windows belong (2 on an old brick landmark), wall height.
function facadeMaterial(night, town, tall, rows) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0, side: THREE.DoubleSide });      // both sides: a roof's parapet is seen from behind
  m.userData.night = { value: night }; m.userData.town = { value: town ? 1 : 0 }; m.userData.tall = { value: tall ? 1 : 0 }; m.userData.rows = { value: rows ? 1 : 0 };
  m.onBeforeCompile = sh => {
    sh.uniforms.uNight = m.userData.night; sh.uniforms.uTown = m.userData.town; sh.uniforms.uTall = m.userData.tall; sh.uniforms.uRows = m.userData.rows;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 aUv;\nattribute vec4 aSt;\nvarying vec2 vFuv;\nvarying vec4 vSt;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvFuv = aUv; vSt = aSt;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vFuv;\nvarying vec4 vSt;\nuniform float uNight;\nuniform float uTown, uTall, uRows;\nfloat cWin = 0.0, cLit = 0.0;")
      .replace("#include <color_fragment>", `#include <color_fragment>
      {
        float st = floor(vSt.x + 0.5), sd = floor(vSt.y + 0.5), bs = fract(sin(sd * 12.9898) * 43758.5453);
        bool town = uTown > 0.5;      // an old brick town: laid brick, stone lintels, front doors, quieter shop signs
        float grain = fract(sin(dot(mod(floor(vFuv * vec2(1.6, 4.0)), 97.0), vec2(12.9898, 78.233))) * 43758.5453);
        if (uRows > 0.5 && st > 7.5) {      // Paris: the leaning storey, with a window in every other bay
          vec2 c = vec2(floor(vFuv.x / 2.4), 0.0); float fx = abs(fract(vFuv.x / 2.4) * 2.4 - 1.2), win = vSt.z * step(mod(c.x, 2.0), 0.5) * step(fx, 0.45) * step(0.6, vFuv.y) * step(vFuv.y, 2.2), rim = vSt.z * step(mod(c.x, 2.0), 0.5) * step(fx, 0.63) * step(0.45, vFuv.y) * step(vFuv.y, 2.4);
          vec3 roof = fract(sd * 0.318) < 0.38 ? vec3(0.34, 0.385, 0.43) : vec3(0.10, 0.115, 0.145);
          diffuseColor.rgb = mix(mix(roof * (0.9 + 0.2 * grain), vColor.rgb, rim), vec3(0.03, 0.04, 0.055), win); cLit = win * step(0.7, fract(sin(c.x * 12.9 + sd) * 437.5));
        } else if (st < 6.5) {
          vec2 cell = st < 0.5 ? vec2(1.7, 3.9) : st < 1.5 ? vec2(3.2, 3.7) : st < 2.5 ? vec2(2.9, 3.8) : st < 3.5 ? vec2(8.0, 3.1) : st < 4.5 ? vec2(3.6, 2.9) : st < 5.5 ? vec2(4.4, 5.6) : vec2(11.0, 6.5);
          vec2 lo = st < 0.5 ? vec2(0.03, 0.24) : st < 1.5 ? vec2(0.16, 0.30) : st < 2.5 ? vec2(0.26, 0.26) : st < 3.5 ? vec2(0.0, 0.40) : st < 4.5 ? vec2(0.32, 0.34) : st < 5.5 ? vec2(0.36, 0.16) : vec2(0.08, 0.58);
          vec2 hi = st < 0.5 ? vec2(0.97, 1.0) : st < 1.5 ? vec2(0.84, 0.82) : st < 2.5 ? vec2(0.74, 0.80) : st < 3.5 ? vec2(1.0, 0.94) : st < 4.5 ? vec2(0.68, 0.76) : st < 5.5 ? vec2(0.64, 0.84) : vec2(0.92, 0.86);
          // a city of towers: its office blocks are old ones with piers running up them, plain ones with small windows, or bands of glass
          float kind = uTall > 0.5 && st > 0.5 && st < 1.5 && vFuv.y > 3.7 ? (bs < 0.42 ? 1.0 : bs < 0.78 ? 2.0 : 3.0) : 0.0;
          if (kind > 2.5) { lo = vec2(0.02, 0.36); hi = vec2(0.98, 0.86); } else if (kind > 1.5) { cell.x = 2.3; lo = vec2(0.27, 0.27); hi = vec2(0.73, 0.76); } else if (kind > 0.5) { cell.x = 2.05; lo = vec2(0.2, 0.3); hi = vec2(0.8, 0.84); }
          bool flats = uRows > 0.5 && st > 0.5 && st < 1.5; if (flats) { cell = vec2(2.4, 3.3); lo = vec2(0.265, 0.10); hi = vec2(0.735, 0.83); }
          // shop fronts at street level on the brick and office blocks
          float old = step(1.5, vSt.z);      // an old brick landmark: no shop fronts, round-headed windows
          // in a town not every block has shops under it: the rest have a front door every few windows
          bool shops = st > 0.5 && st < 2.5 && old < 0.5 && (!town || bs < (st < 1.5 ? 0.8 : 0.45));
          if (shops && vFuv.y < cell.y) { lo = vec2(0.07, 0.10); hi = vec2(0.93, 0.78); }
          vec2 g = vFuv / cell, id = floor(g), f = fract(g), fw = fwidth(g) * 0.75 + 1e-4;
          bool door = town && !shops && old < 0.5 && st > 0.5 && st < 4.5 && !(st > 2.5 && st < 3.5) && id.y == 0.0 && mod(id.x + floor(bs * 7.0), 4.0) < 0.5;
          if (door) { lo = vec2(0.31, 0.03); hi = vec2(0.69, 0.74); }
          vec2 a = smoothstep(lo - fw, lo + fw, f) * (1.0 - smoothstep(hi - fw, hi + fw, f));
          float far = clamp(max(fw.x, fw.y) * 2.2 - 0.25, 0.0, 1.0), det = 1.0 - clamp(max(fw.x, fw.y) * 7.0, 0.0, 1.0);
          float w = mix(a.x * a.y, (hi.x - lo.x) * (hi.y - lo.y), far);
          float H = vSt.w;
          // nothing below ground; a plain band under the roof line (the parapet); blank walls stay blank
          float top = step(H - 1.0, vFuv.y);
          w *= step(0.0, vFuv.y) * min(vSt.z, 1.0) * (1.0 - top);
          float rnd = fract(sin(dot(mod(id, 61.0) + sd * 0.37, vec2(12.9898, 78.233))) * 43758.5453);
          float rn2 = fract(rnd * 57.31);
          bool park = st > 2.5 && st < 3.5, shop = shops && vFuv.y < cell.y, brick = st > 1.5 && st < 2.5;
          vec2 wf = clamp((f - lo) / (hi - lo), 0.0, 1.0);
          // stone buildings have round-headed windows
          if ((st > 4.5 && st < 5.5) || old > 0.5) { vec2 q = vec2((wf.x - 0.5) * 2.0, max(0.0, (wf.y - 0.72) / 0.28)); w *= mix(1.0, 1.0 - smoothstep(0.85, 1.0, dot(q, q)), 1.0 - far); }
          // glass takes the sky: lighter toward the top of each pane, each pane its own shade
          vec3 glass = park ? vec3(0.012) : mix(vec3(0.015, 0.022, 0.035), vec3(0.09, 0.14, 0.19), rnd * rnd) * (0.7 + 0.6 * wf.y);
          vec3 wall = diffuseColor.rgb * (0.92 + 0.16 * grain);
          if (st < 0.5) { glass = mix(glass, diffuseColor.rgb * (0.7 + 0.5 * rn2), 0.6); wall = diffuseColor.rgb * 0.3; }
          else if (!park) {
            // blinds drawn part way down some windows, a bar across the sash, a darker reveal round the frame
            if (!shop && !door && rn2 > 0.55) glass = mix(glass, vec3(0.42, 0.40, 0.35), step(1.0 - (rn2 - 0.55) * 1.6, wf.y) * det);
            float bar = st > 5.5 ? 0.0 : max(1.0 - smoothstep(0.0, 0.035, abs(wf.x - 0.5)), (st > 1.5 ? 1.0 : 0.0) * (1.0 - smoothstep(0.0, 0.03, abs(wf.y - 0.5))));
            vec3 frame = st > 1.5 && st < 4.5 ? vec3(0.62, 0.60, 0.55) : vec3(0.05);
            glass = mix(glass, frame, bar * det * (shop ? 0.0 : 1.0));
            float edge = 1.0 - smoothstep(0.0, 0.06, min(min(wf.x, 1.0 - wf.x), min(wf.y, 1.0 - wf.y)));
            glass = mix(glass, frame * 0.6, edge * det * 0.8);
          }
          if (flats) {      // the long iron balconies of the second and fifth floor, and a ledge at every one
            float gy = f.y * cell.y; bool iron = vSt.z < 1.1 && (id.y == 2.0 || id.y == 5.0) && gy > 0.1 && gy < 1.1;
            wall *= gy < 0.12 ? 1.12 : gy > 3.1 ? 0.82 : 1.0; if (iron) { float bars = mix(0.5, step(0.55, fract(vFuv.x / 0.16)), det); wall = mix(wall, vec3(0.03), 0.75 * bars); glass = mix(glass, vec3(0.02), 0.6 * bars); }
          }
          // courses of brick or stone
          if (brick && town) {
            vec2 bq = vFuv / vec2(0.23, 0.076); bq.x += 0.5 * mod(floor(bq.y), 2.0); vec2 bf = fract(bq);
            float mortar = 1.0 - step(0.07, bf.x) * step(0.16, bf.y), near = clamp(1.0 - fwidth(bq.y) * 1.5, 0.0, 1.0), each = fract(sin(dot(mod(floor(bq), 89.0), vec2(12.9898, 78.233))) * 43758.5453);
            wall *= mix(0.93, (0.8 + 0.36 * each) * (1.0 - 0.5 * mortar), near);
          } else if (brick) wall *= 0.9 + 0.1 * step(0.12, fract(vFuv.y / 0.3));
          if (st > 4.5 && st < 5.5) { wall *= 0.93 + 0.07 * step(0.06, fract(vFuv.y / 1.4)); wall *= 0.9 + 0.1 * smoothstep(0.0, 0.12, abs(f.x - 0.02)); }
          // a sign board over the shop fronts, each shop its own colour; a sill under each window
          if (shop && f.y > 0.8 && !town) { float hue = fract(sin(id.x * 7.13 + sd) * 91.7); wall = mix(wall, 0.10 + 0.32 * (0.5 + 0.5 * cos(6.283 * (hue + vec3(0.0, 0.33, 0.67)))), step(0.35, hue) * 0.85); }
          if (shop && f.y > 0.8 && town) {
            // painted boards in dark colours with a line of gilt lettering
            float hue = fract(sin(id.x * 7.13 + sd) * 91.7);
            vec3 board = hue < 0.3 ? vec3(0.02, 0.07, 0.045) : hue < 0.55 ? vec3(0.018) : hue < 0.72 ? vec3(0.14, 0.02, 0.025) : hue < 0.86 ? vec3(0.025, 0.04, 0.11) : vec3(0.42, 0.38, 0.28);
            float letters = step(0.855, f.y) * step(f.y, 0.935) * step(0.2, f.x) * step(f.x, 0.8) * step(0.35, fract(f.x * 11.0 + hue * 5.0)) * det;
            wall = mix(mix(wall, board, 0.94), hue > 0.86 ? vec3(0.05) : vec3(0.72, 0.58, 0.26), letters);
          }
          // a stone lintel over each window of a brick front, a painted surround and a stone step at each door
          if (brick && town && !shop && !door) wall = mix(wall, vec3(0.56, 0.54, 0.49), det * step(hi.y, f.y) * step(f.y, hi.y + 0.055) * step(lo.x - 0.035, f.x) * step(f.x, hi.x + 0.035) * step(0.0, vFuv.y) * (1.0 - top));
          if (door) {
            float inx = step(lo.x - 0.07, f.x) * step(f.x, hi.x + 0.07);
            wall = mix(wall, vec3(0.74, 0.72, 0.66), inx * step(f.y, hi.y + 0.09) * det);
            if (vFuv.y < 0.32) wall = mix(wall, vec3(0.5, 0.49, 0.46), step(lo.x - 0.13, f.x) * step(f.x, hi.x + 0.13));
            vec3 dc = bs < 0.25 ? vec3(0.015, 0.015, 0.02) : bs < 0.5 ? vec3(0.02, 0.075, 0.04) : bs < 0.75 ? vec3(0.15, 0.018, 0.025) : vec3(0.025, 0.04, 0.11);
            float panel = step(0.14, wf.x) * step(wf.x, 0.86) * (step(0.08, wf.y) * step(wf.y, 0.4) + step(0.48, wf.y) * step(wf.y, 0.8));
            glass = mix(dc * (1.0 + 0.6 * panel * det), vec3(0.05, 0.07, 0.1), step(0.86, wf.y));      // a fanlight over it
          }
          if (!shop && !door && st > 0.5 && st < 5.5 && !park) wall *= 1.0 + 0.22 * det * step(lo.y - 0.045, f.y) * step(f.y, lo.y) * step(lo.x - 0.04, f.x) * step(f.x, hi.x + 0.04);
          if (kind > 0.5) {
            float in2 = smoothstep(lo.x - fw.x, lo.x + fw.x, f.x) * (1.0 - smoothstep(hi.x - fw.x, hi.x + fw.x, f.x)); in2 = mix(in2, hi.x - lo.x, far);
            if (kind < 1.5) wall *= mix(1.12, 0.5, in2);      // dark panels between the piers
            else if (kind < 2.5) wall *= 1.0 - 0.1 * step(0.9, f.y) * det;
            float up = H - vFuv.y; if (kind < 2.5 && H > 24.0) { float band = step(abs(vFuv.y - 11.3), 0.45) + step(abs(up - 8.6), 0.5); wall = mix(wall, diffuseColor.rgb * 1.3, min(band, 1.0)); w *= 1.0 - min(band, 1.0); }      // stone courses above the third floor and under the top two
          }
          // the roof line: a cornice on the old blocks, a dark cap on the glass ones; a darker foot at the pavement
          if (top > 0.5 && brick && town) wall = mix(wall, vec3(0.5, 0.48, 0.43) * (0.82 + 0.18 * step(0.5, fract(vFuv.x / 0.44))), step(H - 0.62, vFuv.y) * 0.85 + 0.0);
          else if (top > 0.5) wall *= st < 0.5 ? 0.6 : st > 1.5 && st < 2.5 ? 1.18 : 0.84;
          if (st > 0.5 && vFuv.y < 0.7 && vFuv.y > 0.0 && !door) wall *= 0.72;
          // floor bands on the towers
          if (st < 0.5) wall *= 0.8 + 0.4 * fract(sin(id.y * 3.7 + sd) * 17.3);
          diffuseColor.rgb = mix(wall, glass, w);
          cWin = park || door ? 0.0 : w; cLit = park || door ? 0.0 : w * step(0.7, rnd);
        } else diffuseColor.rgb *= 0.9 + 0.2 * grain;
      }`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.07, cWin);")
      .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 0.55, cWin);")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.0, 0.8, 0.5) * cLit * uNight * mix(0.9, 0.25 + 0.75 * fract(cLit * 7.3 + vSt.y * 0.13 + floor(vFuv.y / 3.7) * 0.37 + floor(vFuv.x / 3.2) * 0.71), uTall);");
  };
  return m;
}

function canvasTex(w, h, draw) { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d")); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; }

// A line on the map with distances along it.
const NONE = { seg: [], dot: [] };
// (out here, and not where the slabs are built: a material keeps its shader function, and that would keep every list the slabs were built from, 80 MB in London)
const graniteKerb = sh => { sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vKb;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvKb = position;"); sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vKb;").replace("#include <color_fragment>", "#include <color_fragment>\n{ vec2 k = floor(vKb.xz / 0.9); float h = fract(sin(dot(mod(k, 97.0), vec2(12.9898, 78.233))) * 43758.5453), s = fract(sin(dot(floor(mod(vKb.xz, 64.0) * 24.0), vec2(39.346, 11.135))) * 43758.5453); diffuseColor.rgb *= (0.80 + 0.28 * h) * mix(1.0, 0.86 + 0.28 * s, 1.0 - smoothstep(0.02, 0.06, fwidth(vKb.x) + fwidth(vKb.z))); }"); };
export class Line {
  constructor(flat, k = 0.1) {
    const n = flat.length / 2; this.x = new Float32Array(n); this.z = new Float32Array(n); this.s = new Float32Array(n);
    for (let i = 0; i < n; i++) { this.x[i] = flat[i * 2] * k; this.z[i] = flat[i * 2 + 1] * k; if (i) this.s[i] = this.s[i - 1] + Math.hypot(this.x[i] - this.x[i - 1], this.z[i] - this.z[i - 1]); }
    this.len = this.s[n - 1]; this.i = 0;
  }
  // point at s, pushed `off` to the right of the way the line runs
  at(s, off, out) {
    const n = this.x.length; let i = this.i; if (i > n - 2) i = n - 2;
    while (i < n - 2 && this.s[i + 1] < s) i++; while (i > 0 && this.s[i] > s) i--; this.i = i;
    const d = Math.max(this.s[i + 1] - this.s[i], 1e-6), u = (s - this.s[i]) / d, tx = (this.x[i + 1] - this.x[i]) / d, tz = (this.z[i + 1] - this.z[i]) / d;
    out.x = this.x[i] + (this.x[i + 1] - this.x[i]) * u - tz * off; out.z = this.z[i] + (this.z[i + 1] - this.z[i]) * u + tx * off; out.tx = tx; out.tz = tz; return out;
  }
}

export class City {
  static async read(read, meta) { return JSON.parse(new TextDecoder().decode(await read(meta.city.file))); }

  // How far into the evening it is (windows and lamps come on as the sun gets low): at the start, and when another time of day is picked.
  hour(sky, dark) {
    const el = sky && sky.S ? sky.S.sunEl : 30, n = this.night = dark ? 1 : Math.max(0, Math.min(1, (9 - el) / 6)); if (this.own) this.own.night.value = n;
    for (const m of this.mats || []) if (m.userData.night) m.userData.night.value = n; if (this.globe) this.globe.color.set(n > 0.5 ? 0xfff2cc : 0xe9e6da); if (this.made) this.made.hour(n);
  }
  constructor(scene, world, data, quality, sky) {
    this.world = world; this.data = data; this.t = 0; this.seek = 0; this.seen = new Set(); this.told = false;
    const g = this.group = new THREE.Group(); scene.add(g);
    this.low = quality === "low"; this.high = quality === "high"; this.mats = []; this.texs = [];
    this.grid = new Map();            // cell -> { seg: [ax, az, bx, bz, nx, nz, top, ...], dot: [x, z, r, top, ...] }
    this.loose = []; this.blocks = []; this.fences = []; this.down = new Set();      // what weapons can break, and where each is drawn (js/ruin.js); `down`: the buildings that have come down
    this.hour(sky); this.geos = [];
    const Y = this.Y = (x, z) => world.coarse(x, z);
    // a walked route hugs the kerb: note where it runs, 3 m squares, so nothing is parked on it
    if (data.soft) { const S = this.route = new Set(); for (let i = 0; i < world.px.length; i++) S.add(KEY(Math.floor(world.px[i] / 3), Math.floor(world.pz[i] / 3))); }
    world.walkY = (x, z) => this.walkY(x, z);
    const Own = { k22: NewYork, k24: Paris, k25: London }[world.meta.id]; if (Own) Own.ready(data);      // what one city has and no other
    const plan = grow(data, world, this.low); this.edge = plan.edge; this.shut = plan.shut; this.lined = plan.lined;      // where the town ends (js/city-edge.js)
    if (this.high || ((data.made || data.skyline) && !this.low)) this.detail = new Streets(this, sky);      // (Los Angeles and New York have its fronts and street furniture on Medium too)
    this._buildings(); this._walls(); this._walks(); this._water(); this._paint(); this._trees(); this._stones(); this._cars(); this._posts(); this._gate(); this._ships(); this._guide(); if (data.made) this.made = new LosAngeles(this, Line);      // a town with a file of its own for what only it has
    if (this.detail) { this.detail.furnish(Line); this.detail.seal(); this.people = new Pedestrians(this); }
    if (Own) this.own = new Own(this, Buf);
    streetSigns(this, Line); this.rim = new CityEdge(this, plan);
    if (data.traffic) this.traffic = new Traffic(this, Line, ...this.carKit);
  }

  _cell(cx, cz) { const k = KEY(cx, cz); let c = this.grid.get(k); if (!c) this.grid.set(k, c = { seg: [], dot: [] }); return c; }
  _dot(x, z, r, top) { this._cell(Math.floor(x / CELL), Math.floor(z / CELL)).dot.push(x, z, r, top); }
  _seg(ax, az, bx, bz, nx, nz, top) {
    const P = 3;
    for (let cz = Math.floor((Math.min(az, bz) - P) / CELL); cz <= Math.floor((Math.max(az, bz) + P) / CELL); cz++) for (let cx = Math.floor((Math.min(ax, bx) - P) / CELL); cx <= Math.floor((Math.max(ax, bx) + P) / CELL); cx++) this._cell(cx, cz).seg.push(ax, az, bx, bz, nx, nz, top);
  }
  // Something solid is gone (js/ruin.js)
  undot(x, z) { const c = this.grid.get(KEY(Math.floor(x / CELL), Math.floor(z / CELL))), D = c && c.dot; if (!D) return; for (let i = D.length - 4; i >= 0; i -= 4) if (Math.abs(D[i] - x) < 1e-4 && Math.abs(D[i + 1] - z) < 1e-4) D.splice(i, 4); this._room = null; }
  unseg(ax, az, bx, bz) {
    const P = 3; for (let cz = Math.floor((Math.min(az, bz) - P) / CELL); cz <= Math.floor((Math.max(az, bz) + P) / CELL); cz++) for (let cx = Math.floor((Math.min(ax, bx) - P) / CELL); cx <= Math.floor((Math.max(ax, bx) + P) / CELL); cx++) { const c = this.grid.get(KEY(cx, cz)); if (c) for (let i = c.seg.length - 7; i >= 0; i -= 7) if (c.seg[i] === ax && c.seg[i + 1] === az && c.seg[i + 2] === bx && c.seg[i + 3] === bz) c.seg.splice(i, 7); }
    this._room = null;
  }
  _onRoute(x, z) { if (!this.route) return false; const cx = Math.floor(x / 3), cz = Math.floor(z / 3); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (this.route.has(KEY(cx + a, cz + b))) return true; return false; }
  _add(geo, mat, shadow = true) { if (!(mat.roughness < 0.4)) { if (mat.isMeshBasicMaterial) geo.deleteAttribute("normal"); slim(geo); if (!geo.attributes.aSt) weld(geo); } const m = new THREE.Mesh(geo, mat); m.castShadow = shadow; m.receiveShadow = true; this.group.add(m); return m; }

  // ---------------------------------------------------------------- buildings
  _buildings() {
    const Y = this.Y, chunks = new Map(), mat = this.wall = this.detail?.wall || facadeMaterial(this.night, !!this.data.narrow, !!this.data.skyline && !this.data.rows, !!this.data.rows); this.mats.push(mat);
    const hilly = !!(this.data.made || this.data.skyline), FLOOR = [3.9, 3.7, 3.8, 3.1, 2.9, 5.6, 6.5]; this.boxes = []; let apex = null; const gilt = new Buf(), GOLD = [1.0, 0.72, 0.2];
    for (const b of this.data.buildings) {
      const n = b.p.length / 2, X = new Float64Array(n), Z = new Float64Array(n); let area = 0, cx = 0, cz = 0, g0 = Infinity, g1 = -Infinity;
      for (let i = 0; i < n; i++) { X[i] = b.p[i * 2] / 10; Z[i] = b.p[i * 2 + 1] / 10; cx += X[i]; cz += Z[i]; const y = Y(X[i], Z[i]); if (y < g0) g0 = y; if (y > g1) g1 = y; }
      cx /= n; cz /= n;
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; area += X[i] * Z[j] - X[j] * Z[i]; }
      const sign = area < 0 ? 1 : -1;       // which way the outside lies as the outline is walked
      const key = KEY(Math.floor(cx / 256), Math.floor(cz / 256)); let B = chunks.get(key); if (!B) chunks.set(key, B = new Buf());
      if (b.x) { let g = -Infinity; for (let i = 0; i < n; i++) g = Math.max(g, Y(X[i], Z[i])); for (let i = 0; i < n; i++) { const j = (i + 1) % n, l = Math.hypot(X[j] - X[i], Z[j] - Z[i]); if (l > 0.05) this._seg(X[i], Z[i], X[j], Z[j], -(Z[j] - Z[i]) / l * sign, (X[j] - X[i]) / l * sign, g + b.h); } continue; }      // drawn by the town's own file
      const st = b.s, tints = (this.data.made && SUNNY[st]) || TINT[st] || TINT[1], col = b.r === "obelisk" ? [0.47, 0.47, 0.45] : b.t || tints[(b.k === "crown" ? 1 : b.c) % tints.length], seed = b.c;      // the monument is grey granite
      const roof = roofOf(b, Y, this.data.buildings), rh = b.rh || 0, base = b.m ? g1 + b.m : g0 - 0.6, top = g1 + b.h, eave = roof.eave;
      const solid = !b.m || b.m < 2.5, blank = b.r === "obelisk" || (st === 6 && b.c % 3 === 0) ? 0 : b.o ? 2 : b.old ? 1.25 : 1;
      // an obelisk draws in as it rises
      const tp = b.r === "obelisk" ? 0.5 : 1, TX = i => cx + (X[i] - cx) * tp, TZ = i => cz + (Z[i] - cz) * tp;
      let u = 0; const tier = this.data.rows && st === 1 ? 3.3 : FLOOR[st] || 3.7; B.h = eave - g1; const it = { b, mesh: B, v0: B.p.length / 3, g: gilt.p.length / 3, walls: [], X, Z, cx, cz, x0: Math.min(...X), x1: Math.max(...X), z0: Math.min(...Z), z1: Math.max(...Z), keep: !!b.e, g1, base, top, eave, col, area: Math.abs(area) / 2 }; this.blocks.push(it); if (this.detail) this.detail.owner = this.blocks.length - 1;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, dx = X[j] - X[i], dz = Z[j] - Z[i], l = Math.hypot(dx, dz); if (l < 0.05) continue;
        const nx = -dz / l * sign, nz = dx / l * sign;
        // on a hill each side's ground floor is at the street in front of it, a whole number of floors down, so the windows still line up round the corner
        let g = g1; if (hilly && !b.m) { const mx = (X[i] + X[j]) / 2, mz = (Z[i] + Z[j]) / 2, lo = Math.min(Y(X[i] + nx * 2, Z[i] + nz * 2), Y(X[j] + nx * 2, Z[j] + nz * 2), Y(mx + nx * 2, mz + nz * 2)); g = g1 - Math.max(0, Math.floor((g1 - lo) / tier + 0.3)) * tier; } B.h = eave - g;
        const face = b.w ? b.w[i] : -2; if (face === -1) continue;      // (joined houses, as in Paris: another stands against this wall)
        if (face > 0) {      // a blank wall over the roof of a lower neighbour, right up to the top of this one
          const y0 = g1 + face / 10, hi = roof.deck || eave, v0 = B.p.length / 3; B.h = 99; B.quad([X[i], y0, Z[i]], [X[j], y0, Z[j]], [X[j], hi, Z[j]], [X[i], hi, Z[i]], [col[0] * 0.86, col[1] * 0.84, col[2] * 0.82], st, seed, 0, [0, face / 10], [l, face / 10], [l, hi - g1], [0, hi - g1], nx, 0, nz);
          this._seg(X[i], Z[i], X[j], Z[j], nx, nz, hi); it.walls.push({ ax: X[i], az: Z[i], bx: X[j], bz: Z[j], l, nx, nz, g, y0, y1: hi, u0: 0, u1: l, col, win: 0, v0, v1: B.p.length / 3 }); continue;
        }
        if (this.detail) u = this.detail.side(b, sign > 0 ? X[i] : X[j], sign > 0 ? Z[i] : Z[j], nx, nz, l, g, B.h, face) + (sign < 0 ? l : 0);
        const endU = u + (this.detail ? sign : 1) * l, from = B.p.length / 3; if (b.w) (it.at || (it.at = []))[i] = [u, endU];
        B.quad([X[i], base, Z[i]], [X[j], base, Z[j]], [TX(j), eave, TZ(j)], [TX(i), eave, TZ(i)], col, st, seed, l > 2.2 ? blank : 0,
          [u, base - g], [endU, base - g], [endU, eave - g], [u, eave - g], nx, 0, nz);
        if (solid) this._seg(X[i], Z[i], X[j], Z[j], nx, nz, top);
        it.walls.push({ ax: X[i], az: Z[i], bx: X[j], bz: Z[j], l, nx, nz, g, y0: base, y1: eave, u0: u, u1: endU, col, win: l > 2.2 ? blank : 0, f: face, v0: from, v1: B.p.length / 3 });
        u += l;
      }
      // the roof
      const shape = b.r, house = st === 4, rc = (b.slate ? [0.105, 0.115, 0.13] : shape === "dome" || shape === "onion" ? [0.34, 0.37, 0.39] : st === 5 && shape ? col : house || (b.o && shape) ? (this.data.made ? TILES : SHINGLE)[b.c % 4] : ROOF[b.c % 4]).slice(); if (b.k === "plaza" && shape) rc[0] = 0.10, rc[1] = 0.24, rc[2] = 0.19;      // green copper
      if (b.rc) rc.splice(0, 3, ...b.rc); else if (this.data.rows) rc.splice(0, 3, ...(shape && shape !== "flat" ? [0.13, 0.145, 0.175] : [0.33, 0.37, 0.41]));      // (Paris: slate where it leans, zinc where it is flat)
      if (rh > 60 && !b.k && this.data.skyline) rc.splice(0, 3, 0.10, 0.15, 0.19);      // a tower that leans in all the way up is glass, not roof
      const uv = [0, 0], P = i => [TX(i), eave, TZ(i)];
      // the State House dome and the lantern on it are gilded
      const gold = b.k === "statehouse" && (shape === "dome" || (shape === "pyramidal" && Math.abs(area) < 60)), RB = gold ? gilt : B; if (gold) rc[0] = GOLD[0], rc[1] = GOLD[1], rc[2] = GOLD[2];
      if (shape === "pyramidal" || shape === "cone" || shape === "obelisk") {
        const a = [cx, top, cz]; for (let i = 0; i < n; i++) { const j = (i + 1) % n; RB.tri(P(i), P(j), a, rc, STYLE_ROOF, seed, 0, uv, uv, uv, (X[i] + X[j]) / 2 - cx, 1, (Z[i] + Z[j]) / 2 - cz); }
        if (b.k === "temple" && (!apex || top > apex[1])) apex = a;
      } else if (shape === "dome" || shape === "onion") {
        const K = 6; let prev = null;
        for (let k = 0; k <= K; k++) {
          const a = k / K * Math.PI / 2, sc = Math.cos(a) * (shape === "onion" ? 1 + 0.35 * Math.sin(a * 2) : 1), y = eave + Math.sin(a) * rh, ring = [];
          for (let i = 0; i < n; i++) ring.push([cx + (X[i] - cx) * sc, y, cz + (Z[i] - cz) * sc]);
          if (prev) for (let i = 0; i < n; i++) { const j = (i + 1) % n; RB.quad(prev[i], prev[j], ring[j], ring[i], rc, STYLE_ROOF, seed, 0, uv, uv, uv, uv, X[i] + X[j] - 2 * cx, 0.6 + k, Z[i] + Z[j] - 2 * cz); }
          prev = ring;
        }
      } else if (roof.kind === "mansard") {
        lean(this, B, b, X, Z, sign, it, roof, col, g1);
      } else if (roof.kind === "lean") {
        // one slope from wall to wall, and the walls carried up to meet it
        const at = i => [X[i], roof.at(X[i], Z[i]), Z[i]], pts = []; for (let i = 0; i < n; i++) pts.push(new THREE.Vector2(X[i], Z[i]));
        for (const f of THREE.ShapeUtils.triangulateShape(pts, [])) B.tri(at(f[0]), at(f[1]), at(f[2]), rc, STYLE_ROOF, seed, 0, uv, uv, uv, 0, 1, 0);
        for (let i = 0; i < n; i++) { const j = (i + 1) % n, l = Math.hypot(X[j] - X[i], Z[j] - Z[i]); if (l < 0.05) continue; B.quad(P(i), P(j), at(j), at(i), col, st, seed, 0, [0, eave - g1], [l, eave - g1], [l, at(j)[1] - g1], [0, at(i)[1] - g1], -(Z[j] - Z[i]) / l * sign, 0, (X[j] - X[i]) / l * sign); }
      } else if (roof.kind === "ridge") {
        // a ridge along the long way of the building; every corner runs up to it
        const R = roof.ridge;
        for (let i = 0; i < n; i++) { const j = (i + 1) % n, mx = (X[i] + X[j]) / 2 - cx, mz = (Z[i] + Z[j]) / 2 - cz; B.quad(P(i), P(j), R(j), R(i), rc, STYLE_ROOF, seed, 0, uv, uv, uv, uv, mx, 0.4, mz); }
      } else {
        // a flat roof sits below the top of its walls, which stand up round it as a parapet
        const A = Math.abs(area) / 2, ry = roof.deck;
        const pts = []; for (let i = 0; i < n; i++) pts.push(new THREE.Vector2(X[i], Z[i]));
        for (const f of THREE.ShapeUtils.triangulateShape(pts, [])) B.tri([X[f[0]], ry, Z[f[0]]], [X[f[1]], ry, Z[f[1]]], [X[f[2]], ry, Z[f[2]]], rc, STYLE_ROOF, seed, 0, uv, uv, uv, 0, 1, 0);
        // what stands on it: plant rooms and air handlers, where there is room for them
        if (A > 260 && b.h > 9 && !b.k && !this.data.rows) {
          const inPoly = (x, z) => { let hit = false; for (let i = 0, j = n - 1; i < n; j = i++) if ((Z[i] > z) !== (Z[j] > z) && x < (X[j] - X[i]) * (z - Z[i]) / (Z[j] - Z[i]) + X[i]) hit = !hit; return hit; };
          const R = Math.sqrt(A), cnt = 1 + b.c % 3, pc = [rc[0] * 1.5 + 0.06, rc[1] * 1.5 + 0.06, rc[2] * 1.5 + 0.06];
          for (let k = 0; k < cnt; k++) {
            const h1 = Math.sin(b.c * 12.9898 + k * 78.233) * 43758.5453, r1 = h1 - Math.floor(h1), h2 = Math.sin(b.c * 39.3 + k * 11.1) * 24634.6, r2 = h2 - Math.floor(h2);
            const hx = Math.min(9, Math.max(1.6, R * (0.07 + 0.09 * r1))), hz = Math.min(9, Math.max(1.6, R * (0.07 + 0.09 * r2))), px = cx + (r1 - 0.5) * R * 0.4, pz = cz + (r2 - 0.5) * R * 0.4, ph = (b.h > 50 ? 4.5 : 1.6) + 2 * r1;
            if (![[-1, -1], [1, -1], [1, 1], [-1, 1]].every(q => inPoly(px + q[0] * (hx + 1.2), pz + q[1] * (hz + 1.2)))) continue;
            this.detail?.roof(px, ry + ph, pz); this.boxes.push({ b, p: [px - hx, pz - hz, px + hx, pz - hz, px + hx, pz + hz, px - hx, pz + hz], bottom: ry, top: ry + ph });      // (Kestrel stands on them and climbs them)
            const c4 = [[px - hx, pz - hz], [px + hx, pz - hz], [px + hx, pz + hz], [px - hx, pz + hz]];
            for (let i = 0; i < 4; i++) { const a = c4[i], d = c4[(i + 1) % 4]; B.quad([a[0], ry, a[1]], [d[0], ry, d[1]], [d[0], ry + ph, d[1]], [a[0], ry + ph, a[1]], pc, STYLE_ROOF, seed, 0, uv, uv, uv, uv, (a[0] + d[0]) / 2 - px, 0, (a[1] + d[1]) / 2 - pz); }
            B.quad([c4[0][0], ry + ph, c4[0][1]], [c4[1][0], ry + ph, c4[1][1]], [c4[2][0], ry + ph, c4[2][1]], [c4[3][0], ry + ph, c4[3][1]], pc, STYLE_ROOF, seed, 0, uv, uv, uv, uv, 0, 1, 0);
          }
        }
      }
      it.v1 = B.p.length / 3; if (gilt.p.length / 3 > it.g) it.gilt = [it.g, gilt.p.length / 3]; if (apex && !apex.it) apex.it = it;
    }
    if (this.detail) this.detail.owner = -1;
    for (const B of chunks.values()) if (B.p.length) { const m = this._add(B.geometry(), mat), mine = this.blocks.filter(it => it.mesh === B); for (const it of mine) it.mesh = m;
      if (this.data.rows) { const at = new Set([0]); for (const it of mine) { at.add(it.v0); at.add(it.v1); for (const w of it.walls) { at.add(w.v0); at.add(w.v1); } } at.delete(B.p.length / 3); const to = weldRuns(m.geometry, [...at].sort((a, b) => a - b)); if (to) for (const it of mine) { it.list = [it.v0, it.v1]; it.v0 = to.get(it.v0); it.v1 = to.get(it.v1); for (const w of it.walls) { w.v0 = to.get(w.v0); w.v1 = to.get(w.v1); } } } }
    if (gilt.p.length) { const gm = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.55, roughness: 0.3, emissive: 0x3a2600 }); this.mats.push(gm); this.gilt = this._add(gilt.geometry(), gm); }
    // the gilded figure on the temple's tallest spire
    if (apex) {
      const gold = new THREE.MeshStandardMaterial({ color: 0xd9a520, metalness: 1, roughness: 0.28 }); this.mats.push(gold);
      const f = new THREE.Group(); f.position.set(apex[0], apex[1], apex[2]); apex.it.figure = f;
      const part = (geo, x, y, z, rz) => { const m = new THREE.Mesh(geo, gold); m.position.set(x, y, z); if (rz) m.rotation.z = rz; f.add(m); };
      part(new THREE.SphereGeometry(0.55, 12, 8), 0, 0.4, 0); part(new THREE.CylinderGeometry(0.24, 0.42, 2.5, 8), 0, 2.1, 0); part(new THREE.SphereGeometry(0.3, 10, 8), 0, 3.6, 0);
      part(new THREE.CylinderGeometry(0.04, 0.12, 1.7, 6), 0.95, 3.55, 0, -Math.PI / 2 + 0.15);
      this.group.add(f);
    }
  }

  // ---------------------------------------------------------------- garden walls (the wall round Temple Square)
  _walls() {
    const Y = this.Y, B = new Buf(), plain = this.data.rows || this.data.town === "london" ? [0.37, 0.345, 0.29] : [0.6, 0.58, 0.53], T = 0.25;      // (old stone quays, and not new concrete)

    for (const w of this.data.walls || []) {
      const h = w.h, road = w.k === "barrier", p = road ? inPieces(w.p) : w.p, bare = w.k === "surf" || w.k === "pier";      // (the sea stops a rig some way out; the pier's rail is drawn with the pier)
      for (let i = 0; i + 3 < p.length; i += 2) {
        const ax = p[i] / 10, az = p[i + 1] / 10, bx = p[i + 2] / 10, bz = p[i + 3] / 10, l = Math.hypot(bx - ax, bz - az); if (l < 0.2) continue;
        const col = road ? (i / 2 % 2 ? [0.62, 0.17, 0.02] : [0.66, 0.65, 0.61]) : plain, nx = -(bz - az) / l * T, nz = (bx - ax) / l * T, y0 = w.k === "rail" && this.data.water ? this.data.water.y - 0.4 : Math.min(Y(ax, az), Y(bx, bz)) - 0.4, y1 = Math.max(Y(ax, az), Y(bx, bz)) + h, v0 = B.p.length / 3, walls = [];
        for (const sd of [-1, 1]) {
          const a = [ax + nx * sd, y0, az + nz * sd], b = [bx + nx * sd, y0, bz + nz * sd], c = [bx + nx * sd, y1, bz + nz * sd], d = [ax + nx * sd, y1, az + nz * sd];
          if (!bare) B.quad(a, b, c, d, col, road ? STYLE_ROOF : 5, 3, 0, [0, y0 - y1 + h], [l, y0 - y1 + h], [l, h], [0, h], nx * sd, 0, nz * sd);
          walls.push({ ax: sd > 0 ? a[0] : b[0], az: sd > 0 ? a[2] : b[2], bx: sd > 0 ? b[0] : a[0], bz: sd > 0 ? b[2] : a[2], l, nx: nx * sd / T, nz: nz * sd / T, y0, y1 });
          if (sd > 0) this._seg(a[0], a[2], b[0], b[2], nx / T, nz / T, y1); else this._seg(b[0], b[2], a[0], a[2], -nx / T, -nz / T, y1);
        }
        if (!bare) B.quad([ax - nx, y1, az - nz], [bx - nx, y1, bz - nz], [bx + nx, y1, bz + nz], [ax + nx, y1, az + nz], col, STYLE_ROOF, 3, 0, [0, 0], [0, 0], [0, 0], [0, 0], 0, 1, 0);
        if (!bare) for (const e of [[ax, az, -1], [bx, bz, 1]]) B.quad([e[0] - nx, y0, e[1] - nz], [e[0] + nx, y0, e[1] + nz], [e[0] + nx, y1, e[1] + nz], [e[0] - nx, y1, e[1] - nz], col, 5, 3, 0, [0, 0], [0.5, 0], [0.5, h], [0, h], (bx - ax) * e[2], 0, (bz - az) * e[2]);
        if (!bare) this.fences.push({ ax, az, bx, bz, y0: Math.min(Y(ax, az), Y(bx, bz)), y1, walls, v0, v1: B.p.length / 3, col });
      }
    }
    if (B.p.length) { const m = this._add(B.geometry(), this.wall); for (const f of this.fences) f.mesh = m; }
  }

  // ---------------------------------------------------------------- pavements and kerbs
  _walks() {
    const Y = this.Y, brick = this.data.paved === "brick", tex = brick ? canvasTex(256, 256, x => {
      // herringbone brick, as Boston's pavements are laid
      x.fillStyle = "#4b2b22"; x.fillRect(0, 0, 256, 256); let s = 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
      const B = (px, py, w, h) => { const v = 0.82 + R() * 0.36, r = 150 * v | 0, g = (70 + R() * 14) * v | 0, b = (52 + R() * 10) * v | 0; x.fillStyle = "rgb(" + r + "," + g + "," + b + ")"; x.fillRect(px + 1, py + 1, w - 2, h - 2); };
      for (let j = -1; j < 9; j++) for (let i = -1; i < 9; i++) { const ox = i * 32 + j * 32, oy = j * 32 - i * 32; for (const dx of [-512, -256, 0, 256]) for (const dy of [-256, 0, 256]) { B(ox + dx, oy + dy, 64, 32); B(ox + dx + 32, oy + dy - 32, 32, 64); } }
    }) : canvasTex(256, 256, x => {
      x.fillStyle = "#b4b1a8"; x.fillRect(0, 0, 256, 256); let s = 11; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < 2600; i++) { const v = 150 + R() * 50 | 0; x.fillStyle = "rgba(" + v + "," + v + "," + (v - 6) + ",.5)"; x.fillRect(R() * 256, R() * 256, 1 + R() * 2, 1 + R() * 2); }
      x.strokeStyle = "rgba(70,68,62,.55)"; x.lineWidth = 2; for (let i = 0; i <= 2; i++) { x.beginPath(); x.moveTo(i * 128, 0); x.lineTo(i * 128, 256); x.moveTo(0, i * 128); x.lineTo(256, i * 128); x.stroke(); }
    });
    this.texs.push(tex);
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }); this.mats.push(mat);
    this.detail?.pave(mat); if (this.detail && this.data.made) mat.color.setRGB(1.2, 1.27, 1.17); else if (this.detail && this.data.skyline && !this.data.rows) mat.color.setRGB(0.82, 0.76, 0.64);      // (warm, sun-worn concrete; New York's is grey and trodden)
    const kerb = new THREE.MeshStandardMaterial({ color: brick ? 0xa9a7a2 : 0x8f8d86, roughness: 0.85 }); this.mats.push(kerb);
    // London and Paris: the kerb is a line of pale granite, seen from above as well as from the street
    const stone = !!(this.detail && (this.data.rows || this.data.town === "london")), EDGE = 0.3; if (stone) { kerb.color.setRGB(0.40, 0.395, 0.375); kerb.polygonOffset = true; kerb.polygonOffsetFactor = -5; kerb.polygonOffsetUnits = -6; kerb.onBeforeCompile = graniteKerb; }
    this.pave = [mat, kerb, brick ? 1.05 : 3];      // (the streets past the edge have the same: js/city-edge.js)
    // (a made town's pavement comes in slabs: where two of them meet there is no kerb)
    const met = new Set(); if (this.data.made || this.data.slabs || this.data.rows) for (const w of this.data.walks) for (let o = w.o, i = 0, n = o.length; i < n; i += 2) met.add(o[i] + "," + o[i + 1] + "," + o[(i + 2) % n] + "," + o[(i + 3) % n]);
    const chunks = new Map(), bucket = (x, z) => { const k = KEY(Math.floor(x / 512), Math.floor(z / 512)); let c = chunks.get(k); if (!c) chunks.set(k, c = { p: [], u: [], kp: [] }); return c; };
    // (where the ground is even, as on most of Paris's squares, a large triangle lies on it as well as sixteen small ones)
    const flat = !!this.data.rows, lies = t => { const h = t.map(v => Y(v.x, v.y)), n = Math.ceil(Math.max(t[0].distanceTo(t[1]), t[1].distanceTo(t[2]), t[2].distanceTo(t[0])) / 8); for (let i = 0; i <= n; i++) for (let j = 0; i + j <= n; j++) { const u = i / n, v = j / n, w = 1 - u - v; if (Math.abs(Y(t[0].x * u + t[1].x * v + t[2].x * w, t[0].y * u + t[1].y * v + t[2].y * w) - h[0] * u - h[1] * v - h[2] * w) > 0.025) return false; } return true; };
    for (const w of this.data.walks) {
      const ring = f => { const a = []; for (let i = 0; i < f.length; i += 2) a.push(new THREE.Vector2(f[i] / 10, f[i + 1] / 10)); return a; };
      const o = ring(w.o), holes = w.h.map(ring), all = o.concat(...holes), c = bucket(o[0].x, o[0].y);
      for (const f of THREE.ShapeUtils.triangulateShape(o, holes)) {
        // wound to face up
        const a = all[f[0]], b = all[f[1]], d = all[f[2]], up = (b.x - a.x) * (d.y - a.y) - (b.y - a.y) * (d.x - a.x) < 0;
        // a triangle is cut up until it is small enough to lie on the ground under it (a long strip of pavement over a
        // rise stood up to half a metre clear of it)
        const todo = [up ? [a, b, d] : [a, d, b]], MAX = 16, K = brick ? 1.05 : 3, put = t => { for (const v of t) { c.p.push(v.x, Y(v.x, v.y) + KERB_Y, v.y); c.u.push(v.x / K, v.y / K); } };
        while (todo.length) {
          const t = todo.pop(), l0 = t[0].distanceTo(t[1]), l1 = t[1].distanceTo(t[2]), l2 = t[2].distanceTo(t[0]), m = Math.max(l0, l1, l2);
          if (m > MAX) { const i = m === l0 ? 0 : m === l1 ? 1 : 2, p = t[i], q = t[(i + 1) % 3], r = t[(i + 2) % 3], h = new THREE.Vector2((p.x + q.x) / 2, (p.y + q.y) / 2); if (flat && m < 70 && lies(t)) { put(t); continue; } todo.push([p, h, r], [h, q, r]); continue; }
          put(t);
        }
      }
      // the kerb's face, all the way round the outside
      let inn = 0; for (let i = 0; i < o.length; i++) {
        const n = (i + 1) % o.length; if (met.size && met.has(w.o[n * 2] + "," + w.o[n * 2 + 1] + "," + w.o[i * 2] + "," + w.o[i * 2 + 1])) continue;
        const a = o[i], b = o[(i + 1) % o.length], ya = Y(a.x, a.y), yb = Y(b.x, b.y);
        c.kp.push(a.x, ya - 0.05, a.y, b.x, yb - 0.05, b.y, b.x, yb + KERB_Y, b.y, a.x, ya - 0.05, a.y, b.x, yb + KERB_Y, b.y, a.x, ya + KERB_Y, a.y);
        if (stone) {      // (its top, drawn in from the edge; the outline runs either way round, so the inside is worked out once)
          const l = Math.hypot(b.x - a.x, b.y - a.y); if (l < 0.3) continue; if (inn === 0) { let A = 0; for (let q = 0; q < o.length; q++) { const u = o[q], v = o[(q + 1) % o.length]; A += u.x * v.y - v.x * u.y; } inn = A > 0 ? 1 : -1; }
          const nx = -(b.y - a.y) / l * inn * EDGE, nz = (b.x - a.x) / l * inn * EDGE, ua = ya + KERB_Y + 0.008, ub = yb + KERB_Y + 0.008, P = [a.x, ua, a.y], Q = [b.x, ub, b.y], R = [b.x + nx, ub, b.y + nz], S = [a.x + nx, ua, a.y + nz]; if (inn > 0) c.kp.push(...P, ...R, ...Q, ...P, ...S, ...R); else c.kp.push(...P, ...Q, ...R, ...P, ...R, ...S);
        }
      }
    }
    this._walkIndex([...chunks.values()].map(c => c.p)); let at = 0;
    for (const c of chunks.values()) {
      // (the pavement drawn and the one the wheels stand on are the same numbers, held once)
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(this.walkTris.subarray(at, at += c.p.length), 3)); g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(c.u), 2)); g.computeVertexNormals();
      this._add(g, mat, false);
      const k = new THREE.BufferGeometry(); k.setAttribute("position", new THREE.BufferAttribute(new Float32Array(c.kp), 3)); k.computeVertexNormals();
      const m = this._add(k, kerb, false); m.material.side = THREE.DoubleSide;
    }
  }
  // Every pavement triangle as drawn (x, y, z three times), and for each WALK_CELL square of the town the triangles
  // that reach into it: `walkAt` gives a square's place in `walkList`, which holds a count and then that many triangles.
  // Counted first and filled second, in typed arrays, so a city of 250,000 triangles costs little to index as it loads.
  _walkIndex(parts) {
    let n = 0; for (const p of parts) n += p.length; const T = this.walkTris = new Float32Array(n); n = 0; for (const p of parts) { T.set(p, n); n += p.length; }
    let lx = Infinity, lz = Infinity, hx = -Infinity, hz = -Infinity; for (let o = 0; o < T.length; o += 3) { const x = T[o], z = T[o + 2]; if (x < lx) lx = x; if (x > hx) hx = x; if (z < lz) lz = z; if (z > hz) hz = z; }
    const G = this.walkGrid = { x0: Math.floor(lx / WALK_CELL), z0: Math.floor(lz / WALK_CELL), nx: 0, nz: 0 }; G.nx = T.length ? Math.floor(hx / WALK_CELL) - G.x0 + 1 : 0; G.nz = T.length ? Math.floor(hz / WALK_CELL) - G.z0 + 1 : 0;
    const at = this.walkAt = new Int32Array(G.nx * G.nz + 1), each = (o, f) => {
      const ax = T[o], az = T[o + 2], bx = T[o + 3], bz = T[o + 5], cx = T[o + 6], cz = T[o + 8];
      const x0 = Math.floor(Math.min(ax, bx, cx) / WALK_CELL), x1 = Math.floor(Math.max(ax, bx, cx) / WALK_CELL), z0 = Math.floor(Math.min(az, bz, cz) / WALK_CELL), z1 = Math.floor(Math.max(az, bz, cz) / WALK_CELL), few = (x1 - x0 + 1) * (z1 - z0 + 1) <= 4;
      // (a long thin triangle is tried square by square, or the box round it would name hundreds it never touches)
      for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) if (few || triInCell(ax, az, bx, bz, cx, cz, i * WALK_CELL, j * WALK_CELL, WALK_CELL)) f((j - G.z0) * G.nx + i - G.x0);
    };
    for (let o = 0; o < T.length; o += 9) each(o, k => { at[k]++; });
    let q = 0; for (let k = 0; k < at.length; k++) { const c = at[k]; at[k] = q; q += c + 1; }
    const L = this.walkList = new Int32Array(q);
    for (let o = 0; o < T.length; o += 9) each(o, k => { const a = at[k]; L[a + ++L[a]] = o; });
  }
  // How high the pavement is drawn at a spot, or NaN where there is none. The ground a rig drives on is lower than the
  // pavement drawn over it (a low kerb, so a low car gets up it; nothing at all in the first metre), so a rig's model is
  // stood on this height, wheel by wheel (`World.shown`, `sync` in rig-model.js), or it would sink into the paving.
  walkY(x, z) {
    const G = this.walkGrid, i = Math.floor(x / WALK_CELL) - G.x0, j = Math.floor(z / WALK_CELL) - G.z0; if (i < 0 || j < 0 || i >= G.nx || j >= G.nz) return NaN;
    const T = this.walkTris, L = this.walkList, a = this.walkAt[j * G.nx + i];
    for (let k = a + 1, e = a + L[a]; k <= e; k++) {
      const o = L[k], ax = T[o], az = T[o + 2], bx = T[o + 3] - ax, bz = T[o + 5] - az, cx = T[o + 6] - ax, cz = T[o + 8] - az, d = bx * cz - cx * bz; if (!d) continue;
      const px = x - ax, pz = z - az, u = (px * cz - cx * pz) / d, v = (bx * pz - px * bz) / d;
      if (u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6) return T[o + 1] + u * (T[o + 4] - T[o + 1]) + v * (T[o + 7] - T[o + 1]);
    }
    return NaN;
  }

  // ---------------------------------------------------------------- the harbour and the river
  _water() {
    const W = this.data.water; if (!W) return; const p = [];
    for (const w of W.polys) {
      const ring = f => { const a = []; for (let i = 0; i < f.length; i += 2) a.push(new THREE.Vector2(f[i] / 10, f[i + 1] / 10)); return a; };
      const o = ring(w.o), holes = w.h.map(ring), all = o.concat(...holes);
      for (const f of THREE.ShapeUtils.triangulateShape(o, holes)) {
        const a = all[f[0]], b = all[f[1]], d = all[f[2]], up = (b.x - a.x) * (d.y - a.y) - (b.y - a.y) * (d.x - a.x) < 0;
        for (const v of up ? [a, b, d] : [a, d, b]) p.push(v.x, w.y === undefined ? W.y : w.y, v.y);
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(p), 3));
    const nrm = new Float32Array(p.length); for (let i = 1; i < nrm.length; i += 3) nrm[i] = 1; g.setAttribute("normal", new THREE.BufferAttribute(nrm, 3));
    const mat = new THREE.MeshStandardMaterial({ color: this.data.rows || this.data.town === "london" ? 0x35463c : 0x1f4254, roughness: 0.16, metalness: 0.25 }); this.mats.push(mat);
    this._add(g, mat, false);
  }

  // ---------------------------------------------------------------- slate headstones in the burying grounds
  _stones() {
    const T = this.data.stones; if (!T || !T.length) return; const Y = this.Y, n = T.length / 2;
    const geo = new THREE.BoxGeometry(0.5, 0.72, 0.08); { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setX(i, p.getX(i) * 0.86); geo.translate(0, 0.3, 0); }
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }); this.mats.push(mat); this.geos.push(geo);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), Pv = new THREE.Vector3(), C = new THREE.Color(), cells = new Map();
    for (let i = 0; i < n; i++) { const k = KEY(Math.floor(T[i * 2] / 1600), Math.floor(T[i * 2 + 1] / 1600)); let c = cells.get(k); if (!c) cells.set(k, c = []); c.push(T[i * 2] / 10, T[i * 2 + 1] / 10); }
    for (const c of cells.values()) { const n = c.length / 2, m = new THREE.InstancedMesh(geo, mat, n);
    for (let i = 0; i < n; i++) {
      const x = c[i * 2], z = c[i * 2 + 1], h1 = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453, r1 = h1 - Math.floor(h1), h2 = Math.sin(x * 39.34 + z * 11.13) * 24634.63, r2 = h2 - Math.floor(h2);
      E.set((r1 - 0.5) * 0.22, 0.4 + (r2 - 0.5) * 0.3, (r2 - 0.5) * 0.16); Q.setFromEuler(E);
      M.compose(Pv.set(x, Y(x, z) + 0.06, z), Q, S.set(0.8 + r1 * 0.5, 0.6 + r2 * 0.6, 1)); m.setMatrixAt(i, M);
      const v = 0.05 + 0.08 * r1; m.setColorAt(i, C.setRGB(v, v * 1.03, v * 1.06));
    }
    m.computeBoundingSphere(); m.castShadow = !this.low; m.receiveShadow = true; this.group.add(m); }
  }

  // ---------------------------------------------------------------- a frigate at her berth (USS Constitution)
  _ships() {
    const W = this.data.water; if (!this.data.ships || !W) return;
    const black = new THREE.MeshStandardMaterial({ color: 0x0c0c0d, roughness: 0.6 }), white = new THREE.MeshStandardMaterial({ color: 0xe6e2d6, roughness: 0.8 }), wood = new THREE.MeshStandardMaterial({ color: 0x8a6a3e, roughness: 0.85 }),
      spar = new THREE.MeshStandardMaterial({ color: 0xb48a4e, roughness: 0.7 }), copper = new THREE.MeshStandardMaterial({ color: 0x5a3a26, roughness: 0.7 }), rope = new THREE.LineBasicMaterial({ color: 0x1a1612 });
    this.mats.push(black, white, wood, spar, copper, rope);
    for (const sh of this.data.ships) {
      const L = Math.min(sh.len, 64), Bm = Math.min(sh.beam, 13.4) / 2, g = new THREE.Group(); g.position.set(sh.x, W.y, sh.z); g.rotation.y = sh.rot;
      // the hull: half-breadths along her length, bluff at the bow, drawn in at the stern
      const N = 22, half = t => Bm * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t * 2 - 1), t > 0.5 ? 2.6 : 3.4)), 0.55) * (t < 0.12 ? 0.82 + t * 1.5 : 1), zAt = t => (t - 0.5) * L;
      const sheer = t => 0.9 * Math.pow(Math.abs(t * 2 - 1), 2);            // the deck rises toward the ends
      const bands = [[-1.2, 0.5, copper, 0.82], [0.5, 2.5, black, 1], [2.5, 3.5, white, 1.02], [3.5, 5.6, black, 1]];
      for (const [y0, y1, mat, fl] of bands) {
        const p = [];
        for (let i = 0; i < N; i++) for (const sd of [-1, 1]) {
          const t0 = i / N, t1 = (i + 1) / N, a0 = half(t0) * sd, a1 = half(t1) * sd, k0 = y0 < 0 ? 0.7 : fl, s0 = y1 > 5 ? sheer(t0) : 0, s1 = y1 > 5 ? sheer(t1) : 0;
          const q = [[a0 * k0, y0, zAt(t0)], [a1 * k0, y0, zAt(t1)], [a1 * fl, y1 + s1, zAt(t1)], [a0 * fl, y1 + s0, zAt(t0)]];
          for (const k of sd > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) p.push(q[k][0], q[k][1], q[k][2]);
        }
        const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(p), 3)); geo.computeVertexNormals();
        const m = new THREE.Mesh(geo, mat); m.castShadow = true; mat.side = THREE.DoubleSide; g.add(m);
      }
      // gun ports along the white band, the deck
      { const port = new THREE.BoxGeometry(0.12, 0.62, 0.74), n = 15, im = new THREE.InstancedMesh(port, black, n * 2), M = new THREE.Matrix4(); this.geos.push(port);
        for (let i = 0; i < n; i++) for (const sd of [-1, 1]) { const t = 0.17 + i / (n - 1) * 0.66; M.makeTranslation(half(t) * 1.02 * sd, 3.0, zAt(t)); im.setMatrixAt(i * 2 + (sd > 0 ? 1 : 0), M); }
        im.frustumCulled = false; g.add(im);
        const dk = new THREE.Shape(); for (let i = 0; i <= N; i++) { const t = i / N; if (i) dk.lineTo(half(t) * 0.96, zAt(t)); else dk.moveTo(half(t) * 0.96, zAt(t)); } for (let i = N; i >= 0; i--) dk.lineTo(-half(i / N) * 0.96, zAt(i / N));
        const dg = new THREE.ShapeGeometry(dk); dg.rotateX(Math.PI / 2); const d = new THREE.Mesh(dg, wood); d.position.y = 4.9; wood.side = THREE.DoubleSide; g.add(d); }
      // three masts, their yards with the sails furled, the tops, the bowsprit
      const lines = [], cyl = (r0, r1, len, mat) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, len, 8), mat); c.castShadow = true; return c; };
      for (const [t, H] of [[0.74, 50], [0.45, 56], [0.2, 43]]) {
        const z = zAt(t), mast = cyl(0.48, 0.14, H, spar); mast.position.set(0, 4.9 + H / 2, z); g.add(mast);
        [[0.3, 27], [0.55, 21], [0.76, 15], [0.9, 10]].forEach(([f, wd], k) => {
          const y = 4.9 + H * f, yard = cyl(0.17, 0.17, wd, spar); yard.rotation.z = Math.PI / 2; yard.position.set(0, y, z + 0.5); g.add(yard);
          const sail = cyl(0.3, 0.3, wd * 0.86, white); sail.rotation.z = Math.PI / 2; sail.position.set(0, y + 0.36, z + 0.5); g.add(sail);
          lines.push(-wd / 2, y, z + 0.5, 0, 4.9 + H * Math.min(1, f + 0.16), z, wd / 2, y, z + 0.5, 0, 4.9 + H * Math.min(1, f + 0.16), z);
          if (k < 2) { const top = new THREE.Mesh(new THREE.BoxGeometry(3.4 - k, 0.18, 2.6 - k * 0.6), black); top.position.set(0, y + 2.2, z); g.add(top); }
        });
        // shrouds down to the sides, a stay forward
        for (const sd of [-1, 1]) for (let k = -1; k <= 1; k++) lines.push(half(t) * sd, 5.3, z - 2.2 + k * 1.3, sd * 1.2, 4.9 + H * 0.34, z);
        lines.push(0, 4.9 + H, z, 0, 5.6, Math.min(L / 2 + 14, z + H * 0.62));
      }
      { const bl = 25, tilt = 0.36, b = cyl(0.42, 0.16, bl, spar); b.rotation.x = Math.PI / 2 - tilt; b.position.set(0, 5.6 + Math.sin(tilt) * bl / 2, L / 2 - 3 + Math.cos(tilt) * bl / 2); g.add(b); }
      const lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(lines), 3)); g.add(new THREE.LineSegments(lg, rope));
      // the ensign at the stern
      { const fl = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 2.4), new THREE.MeshBasicMaterial({ map: canvasTex(64, 36, x => { for (let i = 0; i < 13; i++) { x.fillStyle = i % 2 ? "#e9e6df" : "#a3202a"; x.fillRect(0, i * 36 / 13, 64, 36 / 13 + 0.5); } x.fillStyle = "#1c2a5a"; x.fillRect(0, 0, 26, 19.5); }), side: THREE.DoubleSide }));
        this.mats.push(fl.material); this.texs.push(fl.material.map); fl.rotation.y = Math.PI / 2; fl.position.set(0, 11.2, -L / 2 - 1.6); g.add(fl); const st = cyl(0.07, 0.05, 8, spar); st.position.set(0, 9, -L / 2 + 0.4); st.rotation.x = -0.25; g.add(st); }
      this.group.add(g);
    }
  }

  // ---------------------------------------------------------------- what is painted on the streets, and the rails

  _paint() {
    const Y = this.Y, chunks = new Map(), o = {}, q = {};
    const WHITE = [0.82, 0.82, 0.78], YELLOW = this.data.white ? WHITE : [0.85, 0.6, 0.06], STEEL = [0.5, 0.5, 0.52], BED = [0.2, 0.2, 0.2];
    const quad = (a, b, c, d, col, dy) => {
      const k = KEY(Math.floor(a.x / 512), Math.floor(a.z / 512)); let B = chunks.get(k); if (!B) chunks.set(k, B = { p: [], c: [] });
      for (const v of [a, b, c, a, c, d]) { B.p.push(v.x, Y(v.x, v.z) + dy, v.z); B.c.push(col[0], col[1], col[2]); }
    };
    // a band along a line from s0 to s1, `hw` either side of `off`
    const band = (L, s0, s1, off, hw, col, dy = 0.035, step = 7) => {
      if (s1 - s0 < 0.1) return;
      const n = Math.max(1, Math.ceil((s1 - s0) / step)); let pl = null, pr = null;
      for (let i = 0; i <= n; i++) {
        const s = s0 + (s1 - s0) * i / n; L.at(s, off - hw, o); L.at(s, off + hw, q);
        const l = { x: o.x, z: o.z }, r = { x: q.x, z: q.z };
        if (pl) quad(pl, l, r, pr, col, dy);
        pl = l; pr = r;
      }
    };
    const near = this.data.left ? -1 : 1;      // the side you drive on
    const dashes = (L, s0, s1, off, col) => { for (let s = s0; s + 3 < s1; s += 12) band(L, s, s + 3, off, 0.07, col); };
    // where people cross: bars, or in London two rows of studs
    const walkway = (L, s0, s1, w) => { if (near < 0) for (let x = -w / 2 + 0.5; x <= w / 2 - 0.5; x += 1.1) { band(L, s0, s0 + 0.12, x, 0.06, WHITE); band(L, s1 - 0.12, s1, x, 0.06, WHITE); } else for (let x = -w / 2 + 1; x <= w / 2 - 1; x += 1.3) band(L, s0, s1, x, 0.3, WHITE); };
    // (London paints them only where there are lights)
    const sig = near < 0 ? this.data.signals || [] : null, crossed = (x, z) => { if (!sig) return true; for (let i = 0; i < sig.length; i += 4) if (Math.hypot(sig[i + 2] - x, sig[i + 3] - z) < 240) return true; return false; };
    for (const st of this.data.streets) {
      if (st.q || st.x) continue;      // (`x`: a way to drive that is no street, as a river bed)
      const L = new Line(st.p), w = st.w, a = Math.min(st.a, L.len * 0.45), b = Math.min(st.b, L.len * 0.45), run = L.len - a - b;
      if (run < 6 || w < 7.5) continue;
      const m0 = a + (st.a ? 5.2 : 0), m1 = L.len - b - (st.b ? 5.2 : 0);
      // crossings: bars across the mouth of the street, and the line to stop at on the side that drives up to it
      if (st.a && run > 16 && crossed(st.p[0], st.p[1])) { walkway(L, a, a + 3, w); if (!st.o) band(L, a + 4, a + 4.4, -w / 4 * near, w / 4 - 0.3, WHITE); }
      if (st.b && run > 16 && crossed(st.p[st.p.length - 2], st.p[st.p.length - 1])) { walkway(L, L.len - b - 3, L.len - b, w); band(L, L.len - b - 4.4, L.len - b - 4, st.o ? 0 : w / 4 * near, st.o ? w / 2 - 0.4 : w / 4 - 0.3, WHITE); }
      if (m1 - m0 < 6) continue;
      const park = w >= 12.5 ? 2.4 : 0, lw = Math.max(2.8, Math.min(3.6, (w - park * 2) / Math.max(1, st.l)));
      if (st.o) { for (let k = 1; k < st.l; k++) dashes(L, m0, m1, (k - st.l / 2) * lw, WHITE); }
      else {
        if (this.data.left) { for (let s = m0; s + 3.5 < m1; s += 6.5) band(L, s, s + 3.5, 0, 0.06, WHITE); }      // (London: broken white down the middle; the yellow is at the kerb, js/city-lon.js)
        else if (this.data.white) { if (st.l > 2) band(L, m0, m1, 0, 0.07, WHITE); else dashes(L, m0, m1, 0, WHITE); }
        else { band(L, m0, m1, -0.14, 0.06, YELLOW); band(L, m0, m1, 0.14, 0.06, YELLOW); }
        for (let k = 1; k < Math.floor(st.l / 2); k++) { dashes(L, m0, m1, k * lw, WHITE); dashes(L, m0, m1, -k * lw, WHITE); }
      }
      if (park) { band(L, m0, m1, w / 2 - park, 0.05, WHITE); band(L, m0, m1, -w / 2 + park, 0.05, WHITE); }
    }
    for (const r of this.data.rails) {
      const L = new Line(r); if (L.len < 4) continue;
      band(L, 0, L.len, 0, 1.25, BED, 0.02); band(L, 0, L.len, -0.72, 0.045, STEEL, 0.045); band(L, 0, L.len, 0.72, 0.045, STEEL, 0.045);
    }
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide }); this.mats.push(mat);
    for (const B of chunks.values()) {
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(B.p), 3)); g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(B.c), 3));
      const nrm = new Float32Array(B.p.length); for (let i = 1; i < nrm.length; i += 3) nrm[i] = 1; g.setAttribute("normal", new THREE.BufferAttribute(nrm, 3));
      this._add(g, mat, false);
    }
  }

  // ---------------------------------------------------------------- street trees
  _trees() {
    const Y = this.Y, T = this.data.trees, cells = new Map(), soft = this.data.soft ? this.data.soft.trees : undefined;      // from `soft` on they stand on the walked route: drawn, not solid
    for (let i = 0; i < T.length; i += 2) { const x = T[i] / 10, z = T[i + 1] / 10, k = KEY(Math.floor(x / 192), Math.floor(z / 192)); let c = cells.get(k); if (!c) cells.set(k, c = []); c.push(x, z, soft === undefined || i / 2 < soft ? 1 : 0); }
    // the trail's leafy trees: three shapes, a full one near the rig and a plain one further off
    const K = cityTrees(this.time = { value: 0 }, this.low, this.data.made ? LEAVES_OF.la : this.data.rows ? LEAVES_OF.paris : this.data.town === "london" ? LEAVES_OF.london : this.data.skyline ? LEAVES_OF.ny : null, this.data.rows || this.data.town === "london"); this.mats.push(K.mat, K.depth); this.geos.push(...K.near, ...K.far); this.groves = [];
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), Pv = new THREE.Vector3(), C = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
    for (const c of cells.values()) {
      const n = c.length / 3, by = [[], [], []]; let sx = 0, sz = 0;
      for (let i = 0; i < n; i++) { const x = c[i * 3], z = c[i * 3 + 1]; by[Math.abs(Math.round(x * 3 + z * 7)) % 3].push(i); sx += x; sz += z; }
      const grove = { x: sx / n, z: sz / n, near: [], far: [] }; this.groves.push(grove);
      by.forEach((list, v) => {
        if (!list.length) return;
        const shape = (v + Math.abs(Math.floor((sx + sz) / n))) % K.near.length;
        const a = new THREE.InstancedMesh(K.near[shape], K.mat, list.length), b = new THREE.InstancedMesh(K.far[shape], K.mat, list.length);
        list.forEach((i, k) => {
          const x = c[i * 3], z = c[i * 3 + 1], h1 = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453, r1 = h1 - Math.floor(h1), h2 = Math.sin(x * 39.34 + z * 11.13) * 24634.63, r2 = h2 - Math.floor(h2);
          const y = Y(x, z) + 0.02, sc = 0.95 + 0.55 * r1, w = 0.9 + 0.3 * r2, t = 0.82 + 0.3 * r2;
          Q.setFromAxisAngle(up, r1 * 6.28); M.compose(Pv.set(x, y, z), Q, S.set(sc * w, sc, sc * w)); a.setMatrixAt(k, M); b.setMatrixAt(k, M);
          C.setRGB(t * (0.96 + 0.1 * r1), t, t * 0.94); a.setColorAt(k, C); b.setColorAt(k, C);
          if (c[i * 3 + 2]) this._dot(x, z, 0.24, y + 3); this.loose.push({ kind: "tree", x, z, y, r: 0.24, h: 6.5 * sc, parts: [[a, k], [b, k]] });
        });
        for (const m of [a, b]) { m.computeBoundingSphere(); m.customDepthMaterial = K.depth; m.castShadow = !this.low; m.receiveShadow = false; this.group.add(m); }
        a.visible = false; grove.near.push(a); grove.far.push(b);
      });
    }
    if (this.high) scannedTrees(this.groves.flatMap(g => g.near.map((near, i) => ({ type: "oak", near, far: g.far[i] }))), this.time, () => this.gone, this.mats);
  }

  // ---------------------------------------------------------------- parked cars along the kerbs of the wide streets
  _cars() {
    const Y = this.Y, o = {}, cars = [], near = this.data.left ? -1 : 1, full = this.data.left ? 0.3 : 0.42;      // (London: on the left, and fewer)
    // mostly white, black, gray and silver, as streets are; a red, a blue, a green or a sand one now and then
    const PAINT = [[0.72, 0.72, 0.71], [0.4, 0.42, 0.44], [0.025, 0.025, 0.028], [0.13, 0.14, 0.155], [0.7, 0.71, 0.72], [0.34, 0.03, 0.03], [0.045, 0.045, 0.05], [0.24, 0.25, 0.265], [0.03, 0.07, 0.17], [0.55, 0.56, 0.57], [0.08, 0.085, 0.095], [0.36, 0.33, 0.27], [0.74, 0.73, 0.69], [0.045, 0.1, 0.085], [0.18, 0.24, 0.31]];
    for (const st of [...this.data.streets, ...this.lined]) {
      if (st.q || st.x) continue; const slim = st.w < 12.5; if (slim && !((this.data.narrow || st.out) && st.w >= 8.4)) continue; const L = new Line(st.p), a = Math.min(st.a, L.len * 0.45) + 9, b = L.len - Math.min(st.b, L.len * 0.45) - 9;
      for (const sd of st.o || slim ? [near] : [-1, 1]) for (let s = a; s + 6 < b; s += 6.3) {
        const h = Math.sin(st.p[0] * 0.129 + st.p[1] * 0.782 + s * 3.77 + sd) * 43758.5453, r = (h - Math.floor(h)) * (slim ? 0.7 : 1); if (r > full) continue;
        const kerb = Math.min(st.w / 2, st.c ? (sd > 0 ? st.c[1] : -st.c[0]) : 99); if (st.c && st.c[1] - st.c[0] < 5.3) continue;      // the real kerb, and room left to pass
        if (this.data.left && !st.out) { L.at(s + 2.6, sd * (kerb + 0.6), o); if (!Number.isFinite(this.walkY(o.x, o.z))) continue; }      // (a street mapped as several side by side has a kerb only at its outer edges)
        L.at(s + 2.6, sd * (kerb - 1.15), o); if (this._onRoute(o.x, o.z)) continue; { const d = this.edge.depth(o.x, o.z); if (d < 15 && (d > -6 || this.shut.has(st))) continue; }      // (room for the roadblocks)
        const r2 = r / full; cars.push({ x: o.x, y: Y(o.x, o.z), z: o.z, yaw: Math.atan2(-o.tx * sd * near, -o.tz * sd * near), r: r2, paint: PAINT[Math.floor(r2 * 97) % PAINT.length] });
        const two = [-1.25, 1.25].map(q => [o.x + o.tx * q, o.z + o.tz * q]); for (const q of two) this._dot(q[0], q[1], 0.95, Y(o.x, o.z) + 1.7); this.loose.push({ kind: "car", x: o.x, z: o.z, y: Y(o.x, o.z), r: 0.95, h: 1.55, dots: two, car: cars[cars.length - 1] });
      }
    }
    // car parks behind the buildings (Los Angeles): a row is the line along the heads of its stalls, 2.7 m each
    for (let q = this.data.lots || [], i = 0; i < q.length; i += 4) {
      const ax = q[i] / 10, az = q[i + 1] / 10, l = Math.hypot(q[i + 2] / 10 - ax, q[i + 3] / 10 - az), tx = (q[i + 2] / 10 - ax) / l, tz = (q[i + 3] / 10 - az) / l, n = Math.round(l / 2.7), full = 0.03 + 0.15 * Math.abs(Math.sin(ax * 0.31 + az * 0.17));
      for (let k = 0; k < n; k++) {
        const h = Math.sin(ax * 1.29 + az * 7.82 + k * 3.77) * 43758.5453, r = h - Math.floor(h); if (r > full) continue;
        const s = (k + 0.5) * 2.7, x = ax + tx * s - tz * 2.75, z = az + tz * s + tx * 2.75, r2 = r / full, back = r2 * 7 % 1 < 0.25 ? -1 : 1, y = Y(x, z) + 0.03; if (this._onRoute(x, z)) continue;
        cars.push({ x, y, z, yaw: Math.atan2(tz * back, -tx * back), r: r2, paint: PAINT[Math.floor(r2 * 97) % PAINT.length] });
        const two = [-1.25, 1.25].map(d => [x - tz * d, z + tx * d]); for (const d of two) this._dot(d[0], d[1], 0.95, y + 1.7); this.loose.push({ kind: "car", x, z, y, r: 0.95, h: 1.55, dots: two, car: cars[cars.length - 1] });
      }
    }
    const mat = carPaint(this.night), go = carPaint(this.night, true); this.mats.push(mat, go); this.parked = new Parked(this, cars, mat); this.carKit = [new Moving(this, go), this.data.cabs ? [...PAINT, ...Array(Math.round(PAINT.length * this.data.cabs / (1 - this.data.cabs))).fill([0.8, 0.4, 0.012])] : PAINT];      // yellow cabs
  }

  // ---------------------------------------------------------------- lamps and traffic lights
  _posts() {
    const Y = this.Y, D = this.data, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), Pv = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    const dark = new THREE.MeshStandardMaterial({ color: 0x16201c, roughness: 0.6, metalness: 0.4 }); this.mats.push(dark);
    const inst = (geo, mat, n) => { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; this.group.add(m); this.geos.push(geo); return m; };
    { const n = D.lamps.length / 2, pole = new THREE.CylinderGeometry(0.06, 0.1, 4.3, 6); pole.translate(0, 2.15, 0);
      const globe = this.globe = new THREE.MeshBasicMaterial({ color: this.night > 0.5 ? 0xfff2cc : 0xe9e6da }); this.mats.push(globe);
      // in 320 m cells, each with its own bounds, so only the lamps in view are drawn
      const ball = new THREE.SphereGeometry(0.27, 8, 5), cells = new Map(); this.geos.push(pole, ball);
      for (let i = 0; i < n; i++) { const x = D.lamps[i * 2] / 10, z = D.lamps[i * 2 + 1] / 10, k = KEY(Math.floor(x / 320), Math.floor(z / 320)); let c = cells.get(k); if (!c) cells.set(k, c = []); c.push(x, z, !D.soft || i < D.soft.lamps ? 1 : 0); }
      for (const c of cells.values()) {
        const m = c.length / 3, a = new THREE.InstancedMesh(pole, dark, m), b = new THREE.InstancedMesh(ball, globe, m);
        for (let i = 0; i < m; i++) { const x = c[i * 3], z = c[i * 3 + 1], y = Y(x, z) + KERB_Y; M.makeTranslation(x, y, z); a.setMatrixAt(i, M); M.makeTranslation(x, y + 4.5, z); b.setMatrixAt(i, M); if (c[i * 3 + 2]) this._dot(x, z, 0.14, y + 4.6); this.loose.push({ kind: "lamp", x, z, y, r: 0.14, h: 4.6, parts: [[a, i], [b, i]] }); }
        a.computeBoundingSphere(); b.computeBoundingSphere(); this.group.add(a, b);
      } }
    // traffic lights: a mast on the kerb, an arm out over the street, a head on the end of it
    { const n = D.signals.length / 4, H = D.left ? 3.95 : 6.3;      // (London's stand on the pavement with no arm)
      const pole = new THREE.CylinderGeometry(0.1, 0.15, H + 0.3, 6); pole.translate(0, (H + 0.3) / 2, 0);
      const arm = new THREE.BoxGeometry(1, 0.13, 0.13); arm.translate(0.5, 0, 0);
      const a = inst(pole, dark, n), b = inst(arm, dark, n), c = inst(new THREE.BoxGeometry(0.36, 1.1, 0.34), dark, n);
      const lamp = new THREE.SphereGeometry(0.115, 8, 6);
      // two sets, so the cross street's lights run opposite
      this.lights = [0, 1].map(() => [0xff2a1c, 0xffb21c, 0x2ee06a].map(col => { const m = new THREE.MeshBasicMaterial({ color: col }); m.userData.on = new THREE.Color(col); m.userData.off = new THREE.Color(col).multiplyScalar(0.13); this.mats.push(m); return m; }));
      const sets = [[], []];
      for (let i = 0; i < n; i++) {
        let hx = D.signals[i * 4 + 2] / 10, hz = D.signals[i * 4 + 3] / 10; const px = D.signals[i * 4] / 10, pz = D.signals[i * 4 + 1] / 10, y = Y(px, pz) + KERB_Y;
        const dx = hx - px, dz = hz - pz, l = Math.hypot(dx, dz), ang = Math.atan2(-dz, dx); if (D.left) { hx = px + dx / l * 0.3; hz = pz + dz / l * 0.3; }
        M.makeTranslation(px, y, pz); a.setMatrixAt(i, M);
        Q.setFromAxisAngle(up, ang); M.compose(Pv.set(px, y + H, pz), Q, S.set(D.left ? 0.3 : l + 0.2, 1, 1)); b.setMatrixAt(i, M);
        M.compose(Pv.set(hx, y + H - 0.62, hz), Q, S.set(1, 1, 1)); c.setMatrixAt(i, M);
        const it = { kind: "signal", x: px, z: pz, y, r: 0.17, h: H, parts: [[a, i], [b, i], [c, i]] }; this.loose.push(it);
        sets[Math.abs(dx) > Math.abs(dz) ? 0 : 1].push([hx, y + H - 0.62, hz, -dz / l, dx / l, it]);
        this._dot(px, pz, 0.17, y + H);
      }
      sets.forEach((list, g) => { for (let k = 0; k < 3; k++) { const m = inst(lamp, this.lights[g][k], list.length * 2); list.forEach((q, i) => { for (const sd of [-1, 1]) { M.makeTranslation(q[0] + q[3] * 0.19 * sd, q[1] + (1 - k) * 0.34, q[2] + q[4] * 0.19 * sd); m.setMatrixAt(i * 2 + (sd > 0 ? 1 : 0), M); q[5].parts.push([m, i * 2 + (sd > 0 ? 1 : 0)]); } }); } });
      this._lights(); }
  }
  _lights() {
    if (!this.lights) return;
    this.lights.forEach((set, g) => { const t = (this.t + g * 11) % 22, on = this.hold != null ? (this.hold === g ? 2 : 0) : t < 9 ? 2 : t < 11 ? 1 : 0; set.forEach((m, k) => m.color.copy(k === on ? m.userData.on : m.userData.off)); });
  }

  // ---------------------------------------------------------------- Eagle Gate: four arms over State Street, an eagle on top
  _gate() {
    const s = this.data.sights.find(q => q[0] === "Eagle Gate"); if (!s) return;
    // the street it spans: the nearest one, and any carriageway running beside it (State Street is mapped as two)
    const near = [];
    for (const st of this.data.streets) { if (st.w <= 9) continue; let hit = null;
      for (let i = 0; i + 3 < st.p.length; i += 2) {
        const ax = st.p[i] / 10, az = st.p[i + 1] / 10, bx = st.p[i + 2] / 10, bz = st.p[i + 3] / 10, l = Math.hypot(bx - ax, bz - az) || 1;
        const t = Math.max(0, Math.min(1, ((s[1] - ax) * (bx - ax) + (s[2] - az) * (bz - az)) / (l * l))), qx = ax + (bx - ax) * t, qz = az + (bz - az) * t, d = Math.hypot(qx - s[1], qz - s[2]);
        if (d < 32 && (!hit || d < hit.d)) hit = { d, x: qx, z: qz, tx: (bx - ax) / l, tz: (bz - az) / l, w: st.w };
      }
      if (hit) near.push(hit); }
    near.sort((a, b) => a.d - b.d); const best = near[0]; if (!best) return;
    // how far the kerbs are to either side, across the way the street runs
    let lo = Infinity, hi = -Infinity;
    for (const q of near) { if (Math.abs(q.tx * best.tx + q.tz * best.tz) < 0.9) continue; const o = -(q.x - s[1]) * best.tz + (q.z - s[2]) * best.tx; lo = Math.min(lo, o - q.w / 2); hi = Math.max(hi, o + q.w / 2); }
    const mid = (lo + hi) / 2, span = (hi - lo) / 2 + 1.6, deep = 4.5, gx = s[1] - best.tz * mid, gz = s[2] + best.tx * mid;
    const y0 = this.Y(gx, gz), g = new THREE.Group(); g.position.set(gx, y0, gz); g.rotation.y = Math.atan2(-best.tx, -best.tz);
    const bronze = new THREE.MeshStandardMaterial({ color: 0x6b4a1e, metalness: 0.75, roughness: 0.42 }), stone = new THREE.MeshStandardMaterial({ color: 0xb9b4a8, roughness: 0.9 }); this.mats.push(bronze, stone);
    const c = Math.cos(g.rotation.y), sn = Math.sin(g.rotation.y);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const x = sx * span, z = sz * deep, pier = new THREE.Mesh(new THREE.BoxGeometry(1.5, 5, 1.5), stone); pier.position.set(x, 2.5, z); pier.castShadow = true; g.add(pier);
      const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(x, 5, z), new THREE.Vector3(x * 0.5, 13.5, z * 0.5), new THREE.Vector3(0, 11.4, 0));
      const arm = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.22, 6), bronze); arm.castShadow = true; g.add(arm);
      this._dot(gx + x * c + z * sn, gz - x * sn + z * c, 1.05, y0 + 5);
    }
    const hive = new THREE.Mesh(new THREE.SphereGeometry(0.95, 12, 10), bronze); hive.scale.y = 1.15; hive.position.y = 12; g.add(hive);
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8), bronze); body.scale.set(0.8, 1, 1.5); body.position.y = 13.5; g.add(body);
    for (const sd of [-1, 1]) { const wing = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.1, 1.1), bronze); wing.position.set(sd * 1.6, 13.95, 0); wing.rotation.z = sd * 0.32; g.add(wing); }
    this.group.add(g);
  }

  // ---------------------------------------------------------------- the tour: arrows on the street to follow
  _guide() {
    const w = this.world, Y = this.Y, p = [], o = {}, D = this.data;
    // on a walked route the line runs over pavements and squares as well as streets: `lift` says which, 2 m apart
    // A pavement is found by looking it up: the line lies on it where one is drawn, and on the street where the route
    // is marked as pavement and none is (a crossing), or it would hang a kerb's height over the asphalt there.
    const up = (s, X, Z) => { const wy = this.walkY(X, Z); if (wy === wy) return wy - Y(X, Z) + 0.05; if (!D.lift) return 0.06; const i = Math.min(D.lift.length - 2, Math.max(0, Math.floor(s / 2))), u = Math.min(1, Math.max(0, s / 2 - i)), H = [0.06, 0.15, 0.06]; return H[D.lift[i]] * (1 - u) + H[D.lift[i + 1]] * u; };
    for (let s = 20; s < w.length - 6; s += 13) {
      w.pathAt(s, o); const x = o.x, z = o.z, tx = o.hx, tz = o.hz, nx = -tz, nz = tx, more = D.line ? 0.03 : 0;
      const P = (a, b) => { const X = x + tx * a + nx * b, Z = z + tz * a + nz * b; p.push(X, Y(X, Z) + up(s, X, Z) + more, Z); };
      for (const sd of [-1, 1]) { P(1.1, 0); P(-0.2, sd * 1.15); P(-0.75, sd * 1.15); P(1.1, 0); P(-0.75, sd * 1.15); P(0.5, 0); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(p), 3));
    const mat = new THREE.MeshBasicMaterial({ color: 0xffb02e, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }); this.mats.push(mat);
    const m = this.arrows = new THREE.Mesh(g, mat); m.renderOrder = 2; this.group.add(m);
    if (D.line !== "brick") return;
    // the Freedom Trail's own mark: a line of red brick set in the ground from end to end
    const q = [], uv = []; let pl = null, pr = null, ps = 0;
    for (let s = 0; s <= w.length; s += 1.5) {
      w.pathAt(s, o); const hw = D.paved ? 0.31 : 0.26, nx = -o.hz * hw, nz = o.hx * hw, l = [o.x - nx, Y(o.x - nx, o.z - nz) + up(s, o.x - nx, o.z - nz) - 0.03, o.z - nz], r = [o.x + nx, Y(o.x + nx, o.z + nz) + up(s, o.x + nx, o.z + nz) - 0.03, o.z + nz];
      if (pl) { for (const v of [pl, l, r, pl, r, pr]) q.push(v[0], v[1], v[2]); uv.push(0, ps, 0, s, 1, s, 0, ps, 1, s, 1, ps); }
      pl = l; pr = r; ps = s;
    }
    const tex = canvasTex(32, 64, x => { x.fillStyle = "#4a1a12"; x.fillRect(0, 0, 32, 64); for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { const v = 120 + ((i * 7 + j * 13) % 5) * 9; x.fillStyle = "rgb(" + v + "," + (v * 0.3 | 0) + "," + (v * 0.22 | 0) + ")"; x.fillRect(j * 16 + 1, i * 16 + 1, 14, 14); } if (D.paved) { x.fillStyle = "#b9b5aa"; x.fillRect(0, 0, 4, 64); x.fillRect(28, 0, 4, 64); } });      // on brick paving the line is edged in pale stone
    tex.repeat.set(1, 1 / 0.42); this.texs.push(tex);
    const bg = new THREE.BufferGeometry(); bg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(q), 3)); bg.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(uv), 2));
    const nrm = new Float32Array(q.length); for (let i = 1; i < nrm.length; i += 3) nrm[i] = 1; bg.setAttribute("normal", new THREE.BufferAttribute(nrm, 3));
    const bm = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }); this.mats.push(bm);
    const line = new THREE.Mesh(bg, bm); line.receiveShadow = true; line.renderOrder = 1; this.group.add(line);
  }

  // ---------------------------------------------------------------- what is solid
  // Walls, trunks and posts stop a rig: tested at its nose, middle and tail, as the trail's trees are.
  collide(v, R) {
    let hit = 0, lx = 0, lz = 0, met = null; const vx = v.v[0], vz = v.v[2]; if (v.slim > this.t) R *= SLIM;
    // Where its nose, middle and tail were at the last look (a frame ago, which at speed is a metre or two): a wall that one of them
    // has crossed since then stops it, however far behind the face it is by now. Without this a fast rig was through a wall between
    // two looks. Not after a jump to another place.
    let W = v._wall; const swept = W && this.t - W[6] < 0.25 && Math.hypot(v.p[0] - W[2], v.p[2] - W[3]) < 8; if (!W) W = v._wall = [0, 0, 0, 0, 0, 0, 0];
    for (let k = -0.5, n = 0; k <= 0.5; k += 0.5, n += 2) {
      const cx = v.p[0] - v.m[6] * v.L * k, cz = v.p[2] - v.m[8] * v.L * k, c = this.grid.get(KEY(Math.floor(cx / CELL), Math.floor(cz / CELL))) || NONE;
      const push = (nx, nz, pen, lever = ROUND) => {
        if (lx * nx + lz * nz < -0.5) v.slim = this.t + 2; lx = nx; lz = nz;      // walls on both sides of it at once: mirrors in, and squeeze through
        v.p[0] += nx * pen; v.p[2] += nz * pen;
        const h = v.bump(-v.m[6] * v.L * k * lever, -v.m[8] * v.L * k * lever, nx, nz, WALL_BOUNCE, WALL_RUB); hit = Math.max(hit, h); return h;
      };
      const sg = v.rig?.slinger || v.tracks?.on ? NONE.seg : c.seg;
      for (let i = 0; i < sg.length; i += 7) {
        if (v.p[1] - 1.2 > sg[i + 6]) continue;
        const ax = sg[i], az = sg[i + 1], dx = sg[i + 2] - ax, dz = sg[i + 3] - az, l2 = dx * dx + dz * dz, t = ((cx - ax) * dx + (cz - az) * dz) / l2;
        if (t >= 0 && t <= 1) {
          const sd = (cx - ax) * sg[i + 4] + (cz - az) * sg[i + 5]; let inside = sd > -BEHIND;
          if (!inside && swept) { const ox = W[n] - ax, oz = W[n + 1] - az, was = ox * sg[i + 4] + oz * sg[i + 5]; if (was > 0) { const f = was / (was - sd), tc = (ox * dx + oz * dz) / l2 * (1 - f) + t * f; inside = tc >= 0 && tc <= 1; } }      // came through the face itself, not round its end
          if (sd < R && inside) push(sg[i + 4], sg[i + 5], R - sd, 1);
        }
        else { const qx = t < 0 ? ax : sg[i + 2], qz = t < 0 ? az : sg[i + 3], ex = cx - qx, ez = cz - qz, d = Math.hypot(ex, ez); if (d < R && d > 1e-3 && ex * sg[i + 4] + ez * sg[i + 5] > -0.1) push(ex / d, ez / d, R - d); }
      }
      const dt = c.dot;
      for (let i = 0; i < dt.length; i += 4) {
        if (v.p[1] - 1.2 > dt[i + 3]) continue;
        const ex = cx - dt[i], ez = cz - dt[i + 1], d = Math.hypot(ex, ez), min = R + dt[i + 2];
        if (d < min && d > 1e-3) { const h = push(ex / d, ez / d, (min - d) * 0.6); if (h > 4 && (!met || h > met[2])) met = [dt[i], dt[i + 1], h]; }
      }
    }
    if (met && this.world && this.world.ruin) this.world.ruin.rammed(v, met, vx, vz);      // (a parked car, hit hard)
    { const h = this.edge.hold(v, R, v.p[1] - v.cgH - this.Y(v.p[0], v.p[2]), WALL_BOUNCE, WALL_RUB); if (h > 0) { hit = Math.max(hit, h); v.rimmed = h; } }      // the end of town, for everyone
    if (this.traffic) { const car = this.traffic.meet(v, vx, vz); if (car > 1.5) v._hit((car - 1.5) * 3, "car"); }
    for (let k = -0.5, n = 0; k <= 0.5; k += 0.5, n += 2) { W[n] = v.p[0] - v.m[6] * v.L * k; W[n + 1] = v.p[2] - v.m[8] * v.L * k; } W[6] = this.t;
    if (hit > 1.5) v._hit((hit - 1.5) * 4, "wall");
  }

  // The place nearest to (x, z) with nothing solid within R of it, for the convoy rig's line. Between two walls closer
  // together than that it ends up in the middle; never moved by more than `most`.
  clear(x, z, y, R, most = 1.2) {
    let qx = x, qz = z;
    for (let n = 0; n < 6; n++) {
      let bx = 0, bz = 0, b = 0.01, ox = 0, oz = 0, o = 0;      // the deepest push, and the deepest the other way
      const take = (nx, nz, pen) => { if (pen > b) { if (bx * nx + bz * nz < -0.3 && b > o) { ox = bx; oz = bz; o = b; } bx = nx; bz = nz; b = pen; } else if (bx * nx + bz * nz < -0.3 && pen > o) { ox = nx; oz = nz; o = pen; } };
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const c = this.grid.get(KEY(Math.floor(qx / CELL) + i, Math.floor(qz / CELL) + j)); if (!c) continue; const sg = c.seg, dt = c.dot;
        for (let k = 0; k < sg.length; k += 7) {
          if (y > sg[k + 6]) continue;
          const dx = sg[k + 2] - sg[k], dz = sg[k + 3] - sg[k + 1], t = Math.max(0, Math.min(1, ((qx - sg[k]) * dx + (qz - sg[k + 1]) * dz) / (dx * dx + dz * dz))), ex = qx - sg[k] - dx * t, ez = qz - sg[k + 1] - dz * t, d = Math.hypot(ex, ez);
          if (d < R && d > 1e-3 && ex * sg[k + 4] + ez * sg[k + 5] > 0) take(ex / d, ez / d, R - d);
        }
        for (let k = 0; k < dt.length; k += 4) { if (y > dt[k + 3]) continue; const ex = qx - dt[k], ez = qz - dt[k + 1], d = Math.hypot(ex, ez), m = R + dt[k + 2]; if (d < m && d > 1e-3) take(ex / d, ez / d, m - d); }
      }
      if (b <= 0.01) break;
      if (o > 0) { const m = (b - o) / 2; qx += bx * m; qz += bz * m; break; }
      qx += bx * b; qz += bz * b;
    }
    const m = Math.hypot(qx - x, qz - z); return m > most ? [x + (qx - x) * most / m, z + (qz - z) * most / m] : [qx, qz];
  }
  // How much street there is each side of the route at s: [left, right], metres to the nearest wall or post, 8 at the most. The streets
  // of an old town are narrower than the width the route is mapped with.
  room(s) {
    const k = Math.round(s / 2), R = this._room || (this._room = new Map()); let r = R.get(k); if (r) return r;
    const w = this.world, o = {}; w.pathAt(k * 2, o); const y = w.height(o.x, o.z);
    r = [-1, 1].map(q => { const f = this.sight(o.x, o.z, o.x - o.hz * 8 * q, o.z + o.hx * 8 * q, y); return f < 1 ? this._wall(o, q, y) : 8; });
    // posts, trees, parked cars and the like, by the nearest edge of each
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const c = this.grid.get(KEY(Math.floor(o.x / CELL) + i, Math.floor(o.z / CELL) + j)); if (!c) continue; const D = c.dot;
      for (let n = 0; n < D.length; n += 4) { const dx = D[n] - o.x, dz = D[n + 1] - o.z, f = dx * o.hx + dz * o.hz, l = dx * -o.hz + dz * o.hx; if (Math.abs(f) > 1.7 + D[n + 2] || D[n + 3] < y + 0.3) continue; const e = Math.max(0, Math.abs(l) - D[n + 2]), h = l < 0 ? 0 : 1; if (e < r[h]) r[h] = e; } }
    R.set(k, r); return r;
  }
  // The line race rivals take, worked out the first time there is a race here, and the room either side of it.
  raceLine() {
    if (this._line) return this._line;
    const at = (x, z) => { const l = []; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const c = this.grid.get(KEY(Math.floor(x / CELL) + i, Math.floor(z / CELL) + j)); if (c) l.push(c); } return l; };
    const on = Object.create(this); on.world = cityLine(this.world, at); on._room = new Map();
    return this._line = { world: on.world, room: Object.assign(s => on.room(s), { narrow: !!this.data.narrow }) };
  }
  _wall(o, q, y) { let a = 0, b = 8; for (let i = 0; i < 6; i++) { const m = (a + b) / 2; if (this.sight(o.x, o.z, o.x - o.hz * m * q, o.z + o.hx * m * q, y) < 1) b = m; else a = m; } return a; }
  // How far along the line from the rig (ax, az) to the camera (bx, bz, at height y) the view stays clear of walls: 1 for
  // all of it, less where a wall taller than the camera stands in the way.
  sight(ax, az, bx, bz, y) {
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz); if (len < 0.5) return 1; let best = 1, last = -1;
    for (let d = 0; d <= len + 7.9; d += 8) {
      const u = Math.min(1, d / len), k = KEY(Math.floor((ax + dx * u) / CELL), Math.floor((az + dz * u) / CELL)); if (k === last) continue; last = k;
      const c = this.grid.get(k); if (!c) continue; const sg = c.seg;
      for (let i = 0; i < sg.length; i += 7) {
        if (sg[i + 6] < y + 0.3) continue;
        const ex = sg[i + 2] - sg[i], ez = sg[i + 3] - sg[i + 1], den = dx * ez - dz * ex; if (Math.abs(den) < 1e-9) continue;
        const t = ((sg[i] - ax) * ez - (sg[i + 1] - az) * ex) / den, q = ((sg[i] - ax) * dz - (sg[i + 1] - az) * dx) / den;
        if (t > 0 && t < best && q >= 0 && q <= 1) best = t;
      }
    }
    return best < 1 ? Math.max(0.22, best - 0.7 / len) : 1;
  }

  // Every physics step: keep the rigs out of the walls, the posts and the traffic.
  solid(game) {
    const v = game.veh;
    this.collide(v, game.rig.slinger ? .26 : game.rig.w * .55);
    if (game.convoy && game.convoy.veh && !game.convoy.remote) this.collide(game.convoy.veh, (game.convoyRig ? game.convoyRig.w : game.rig.w) * 0.55);
    if (game.race && game.race.cars && game.race._mine()) for (const r of game.race.cars) if (r.veh !== v) this.collide(r.veh, r.rig.w * 0.55);      // race rivals: the walls and the cars are there for them too
  }

  // Once a frame: run the traffic and the lights, and keep track of the tour.
  step(game, dt) {
    const v = game.veh, w = this.world;
    this.detail?.update(v.p[0], v.p[2]);
    this.people?.update(dt, v.p);
    this.own?.step(dt, v.p[0], v.p[2], game.renderer && game.renderer.domElement.height / (2 * Math.tan(game.camera.fov * Math.PI / 360)));
    if (!this.map && game.hud) this.map = new CityMap(game, this);      // the Map key, once the rig controls exist
    if (this.data.line && game.markers && game.markers.lineMat.visible) game.markers.lineMat.visible = false;      // the brick line and its arrows mark the way here
    if (this.groves) { this.time.value += dt; const px = v.p[0], pz = v.p[2];
      for (const g of this.groves) { const d = Math.hypot(g.x - px, g.z - pz), near = !this.low && d < (g.on ? 150 : 130); if (near !== !!g.on) { g.on = near; for (const m of g.near) m.visible = near; for (const m of g.far) m.visible = !near; } } }
    if (this.made) this.made.step(dt, v.p);
    if (this.parked) this.parked.step(v.p[0], v.p[2]);
    if (v.rimmed) { this.rim.struck(game, v.rimmed); v.rimmed = 0; } this.rim.step(game, dt);
    if (this.traffic) this.traffic.step(game, dt);
    this.t += dt; if ((this.t * 2 | 0) !== this._lt) { this._lt = this.t * 2 | 0; this._lights(); }
    // Off the tour and back on it somewhere else: pick the tour up from there.
    const i = game.pi, off = Math.hypot(w.px[i] - v.p[0], w.pz[i] - v.p[2]);
    if (off < 30) this.seen.add(Math.floor(game.s / 100));
    else if ((this.seek -= dt) <= 0) { this.seek = 0.5; const nd = w.nd, ns = w.ns, j = w.nearestOnPath(v.p[0], v.p[2]); if (w.nd < 25) game.pi = j; w.nd = nd; w.ns = ns; }
    // a run only counts as a time if most of the tour was driven
    if (!this.told && game.s > w.length - 40 && !game.done) {
      this.told = true;
      if (this.seen.size < Math.floor(w.length / 100) * 0.8) { game.skipped = true; game.hud.say("You cut the tour short, so this run will not count as a time.", 5); }
    }
  }

  dispose() { this.gone = true;
    this.people?.dispose();
    this.detail?.dispose();
    if (this.map) this.map.dispose(); if (this.rim) this.rim.dispose();
    this.group.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    for (const m of this.mats) m.dispose(); for (const t of this.texs) t.dispose();
    this.group.removeFromParent();
  }
}
