// node tools/rig-hero/ease.mjs [trails] : a few places where the plain trail, with no obstacle named there, stopped nearly every rig or
// tipped it over: the mapped line crosses a bank or a ledge that people drive round, or a ford with a hole beside it. Writes
// each into the trail file as `ease`, in the form of `shelf` (see shelves.mjs), and js/world.js lays the ground there level across
// and no steeper than `up` along the line. Run it again after a re-bake, once the places have been looked at again.
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "../../client/games/rig-hero/tests/harness.mjs";
import { World } from "../../client/games/rig-hero/js/world.js";
// trail: [from, to (metres along), steepest rise per metre]
export const PLACES = {
  t25: [[2436, 2462, 0.3]],        // the way out of the creek leaned 20 degrees into a pool over a metre deep
  t36: [[5504, 5530, 0.5]]         // a ledge leaning 38 degrees
};
for (const id of (process.argv[2] || Object.keys(PLACES).join()).split(",")) {
  const file = path.join(ROOT, "data", id, "meta.json"), text = fs.readFileSync(file, "utf8"), meta = JSON.parse(text); delete meta.ease;
  const w = new World(JSON.parse(JSON.stringify(meta)), async f => fs.readFileSync(path.join(ROOT, "data", id, f))); await w.init(); await w.loadAll();
  meta.ease = PLACES[id].map(([from, to, up]) => {
    if (w.obstacles.some(o => o.s1 > from && o.s0 < to)) throw new Error(id + ": a named obstacle is in the way");
    let a = 0; while (w.ps[a + 1] <= from) a++; let b = a; while (w.ps[b] < to) b++;
    const y = [], was = []; for (let i = a; i <= b; i++) y.push(w.ground(w.px[i], w.pz[i])); was.push(...y);
    for (let n = 0; n < 4000; n++) { let moved = 0; for (let k = 0; k + 1 < y.length; k++) { const most = up * (w.ps[a + k + 1] - w.ps[a + k]), over = Math.abs(y[k + 1] - y[k]) - most; if (over < 0.001) continue; const q = over / 2 * Math.sign(y[k + 1] - y[k]); if (k > 0) y[k] += q; if (k + 2 < y.length) y[k + 1] -= q; moved = Math.max(moved, over); } if (moved < 0.002) break; }
    console.log(id, from, "to", to, "m: the line moves", Math.max(...y.map((v, k) => Math.abs(v - was[k]))).toFixed(2), "m at most");
    return [a, ...y.map(v => Math.round(v * 100))];
  });
  fs.writeFileSync(file, JSON.stringify(meta) + (text.endsWith("\n") ? "\n" : ""));
}
