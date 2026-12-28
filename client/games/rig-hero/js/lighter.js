// A mesh with fewer triangles over the same points, worked out here instead of downloaded.
//  - Low graphics (`lighten`): the rebuilt rigs hold 140,000 to 270,000 triangles, two to three times what they had, and four of them in a
//    race made a frame on Low half as heavy again. On Low each is thinned to LOW_TRIS as it loads (0.1 to 0.3 s behind the loading screen).
//    The five in js/wrangler.js have lighter files of their own.
//  - The derby (js/wreck.js), whose rigs are cut up and dented.
import { BufferAttribute } from "../vendor/three.module.min.js";
import { MeshoptSimplifier } from "../vendor/meshopt_simplifier.module.js";

const LOW_TRIS = 100000, LOW_OFF = 0.004;      // triangles a whole rig may have on Low, and how far a surface may move, as a share of its mesh's size
export const thinReady = () => MeshoptSimplifier.ready;
export function thin(g, keep, err) {
  const n = g.attributes.position.count, idx = g.index ? Uint32Array.from(g.index.array) : Uint32Array.from({ length: n }, (_, i) => i); if (keep >= 1 || idx.length < 300 || !MeshoptSimplifier.supported) return idx;
  const P = g.attributes.position, f = new Float32Array(n * 3); for (let i = 0; i < n; i++) { f[i * 3] = P.getX(i); f[i * 3 + 1] = P.getY(i); f[i * 3 + 2] = P.getZ(i); }
  return MeshoptSimplifier.simplify(idx, f, 3, Math.max(3, Math.floor(idx.length * keep / 3) * 3), err)[0];
}
export async function lighten(scene) {
  const all = new Set(); let total = 0; scene.traverse(o => { if (o.isMesh && o.geometry.index) { all.add(o.geometry); total += o.geometry.index.count / 3; } });
  const keep = LOW_TRIS / total; if (keep >= 0.95) return; await thinReady();
  for (const g of all) g.setIndex(new BufferAttribute(thin(g, keep, LOW_OFF), 1));
}
