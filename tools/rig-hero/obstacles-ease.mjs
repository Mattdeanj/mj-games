// Make one named obstacle a little lower (or taller): node tools/rig-hero/obstacles-ease.mjs <trail> "<name>" <factor>
// Used after obstacles-site.mjs when a moved obstacle, now on a real climb, stops the test driver with lockers on.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const [id, name, fac] = process.argv.slice(2), k = Number(fac);
const file = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../client/games/rig-hero/data", id, "meta.json");
const meta = JSON.parse(fs.readFileSync(file, "utf8")), ob = meta.obstacles.find(o => o.name === name);
if (!ob || !(k > 0)) { console.error("no such obstacle or factor"); process.exit(1); }
const st = meta.pathStep, P = meta.path.map(p => [p[0] / 10, p[1] / 10]);
const a = Math.max(0, Math.floor((ob.s0 - 16) / st)), b = Math.min(P.length - 1, Math.ceil((ob.s1 + 16) / st));
const near = (x, z, lim) => { for (let i = a; i <= b; i++) if ((P[i][0] - x) ** 2 + (P[i][1] - z) ** 2 < lim * lim) return true; return false; };
let nf = 0, nr = 0;
for (const f of meta.feats) if (near(f[1], f[2], 2.5)) { f[4] = +(f[4] * k).toFixed(2); nf++; }
for (const r of meta.rocks) if (near(r[0] / 10, r[1] / 10, 3.4)) { r[3] = Math.round(r[3] * k); nr++; }
ob.eased = +((ob.eased || 1) * k).toFixed(2);
fs.writeFileSync(file, JSON.stringify(meta));
console.log(id, name, "x" + k, nf, "shapes", nr, "rocks");
