// The bodies rigs collide with (js/bodies.js) against the models as they are drawn. node tests/bodies.mjs        ("Bodies check passed.")
// Prints the row a rig should have when one is out: paste it into js/bodies.js.
import fs from "node:fs/promises";
import { MeshoptDecoder } from "../vendor/meshopt_decoder.module.js";
import * as T from "../vendor/three.module.min.js";
import { GLTFLoader } from "../vendor/GLTFLoader.js";
globalThis.self ??= globalThis; globalThis.createImageBitmap ??= async () => ({ width: 1, height: 1, close() {} });      // (node has no image decoder)
const { RIGS } = await import("../js/rigs.js"), { Vehicle } = await import("../js/physics.js"), { buildRig } = await import("../js/rig-model.js"), { BODY } = await import("../js/bodies.js");
let bad = 0;
for (const rig of RIGS) {
  if (rig.tracks && (rig.tracks.legs || rig.tracks.rotor)) continue;      // (a walker has only its moving legs at this height)
  if (rig.slinger) continue;      // (on foot, drawn by js/sling-model.js: no model file, and they go by their catalogue size)
  const f = await fs.readFile(new URL("../models/" + rig.id + ".glb", import.meta.url)), { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(f.buffer.slice(f.byteOffset, f.byteOffset + f.byteLength), "");
  const v = new Vehicle(rig, []), m = buildRig(rig, v, [], scene); v.p[1] = v.cgH; if (rig.blade) v.tool.at = 0.5; m.sync({ drive: 0, brake: 0, steer: 0, reverse: false, handbrake: false }); m.root.updateMatrixWorld(true);
  const P = new T.Vector3(), X = [], Z = [], top = v.r > 0.7 ? 1.6 : 1, shown = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
  // between bumper and door height, a few stray points left out
  m.root.traverse(o => { if (!o.isMesh || o.isInstancedMesh || !shown(o)) return; const a = o.geometry.attributes.position; for (let i = 0; i < a.count; i++) { P.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); if (P.y >= 0.25 && P.y <= top && isFinite(P.x + P.z)) { X.push(Math.abs(P.x)); Z.push(P.z); } } });
  X.sort((a, b) => a - b); Z.sort((a, b) => a - b); const at = (A, k) => A[Math.floor(A.length * k)], is = [-at(Z, 0.0002), at(Z, 0.9998), at(X, 0.995)].map(x => Math.round(x * 100) / 100), has = BODY[rig.id];
  if (!has || has.some((x, i) => Math.abs(x - is[i]) > 0.05)) { bad++; console.log("FAIL " + JSON.stringify(rig.id) + ": [" + is.join(", ") + "],      (js/bodies.js has " + (has ? has.join(", ") : "no row") + ")"); }
}
if (bad) process.exit(1); console.log(RIGS.length + " rigs. Bodies check passed.");
