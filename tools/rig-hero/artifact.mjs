// node tools/rig-hero/artifact.mjs [out dir] : lay out the phone copy of Rig Hero (a claude.ai artifact, no server).
// Copies the game and the Mud, Steel, and Glory art it shows, points the page at that art, and writes
// publish-N.json: the file lists to publish, each under the per-call limits (250 files, 56 MB).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SRC = path.join(ROOT, "client/games/rig-hero"), ART = path.join(ROOT, "client/games/mud-steel-glory/assets");
const OUT = path.resolve(process.argv[2] || path.join(ROOT, "../rh-artifact"));
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
for (const d of ["css", "js", "vendor", "data"]) fs.cpSync(path.join(SRC, d), path.join(OUT, d), { recursive: true });
const copy = (from, to, keep) => { fs.mkdirSync(path.join(OUT, to), { recursive: true }); for (const f of fs.readdirSync(path.join(ART, from))) if (keep(f)) fs.copyFileSync(path.join(ART, from, f), path.join(OUT, to, f)); };
copy("trails", "art/trails", f => /^t\d+\.webp$/.test(f));
copy("gear/prints", "art/gear/prints", f => f.endsWith(".webp"));
copy("rigs", "art/rigs", f => /-print\.webp$/.test(f) || f === "wrangler-392.webp" || f === "bronco-raptor.webp");
const html = fs.readFileSync(path.join(SRC, "index.html"), "utf8").replace('<script type="module" src="js/app.js"></script>', '<script>window.RH_ART = "art/"; window.RH_STANDALONE = true;</script>\n    <script type="module" src="js/app.js"></script>');
fs.writeFileSync(path.join(OUT, "index.html"), html);
const files = [];
(function walk(d) { for (const f of fs.readdirSync(d).sort()) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else files.push({ as: path.relative(OUT, p).split(path.sep).join("/"), path: p, size: fs.statSync(p).size }); } })(OUT);
// index.html and the code go first, so the first publish is already a working page
files.sort((a, b) => (a.as.startsWith("data/t") ? 1 : 0) - (b.as.startsWith("data/t") ? 1 : 0));
const chunks = [[]]; let n = 0, bytes = 0;
for (const f of files) { if (n >= 250 || bytes + f.size > 56e6) { chunks.push([]); n = 0; bytes = 0; } chunks[chunks.length - 1].push({ as: f.as, path: f.path }); n++; bytes += f.size; }
chunks.forEach((c, i) => fs.writeFileSync(path.join(OUT, "..", `rh-publish-${i + 1}.json`), JSON.stringify(c)));
console.log(`${files.length} files, ${(files.reduce((a, f) => a + f.size, 0) / 1e6).toFixed(0)} MB, ${chunks.length} publish call(s): ${chunks.map(c => c.length).join(", ")} files`);
