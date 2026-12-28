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
for (const d of ["css", "js", "vendor", "models", "textures", "data"]) fs.cpSync(path.join(SRC, d), path.join(OUT, d), { recursive: true });
const HIGH = process.env.HIGH === "1";      // a copy for trying the unfinished High out on a gaming computer: published as its own artifact, never over the phone copy
if (!HIGH) fs.rmSync(path.join(OUT, "textures/high"), { recursive: true, force: true });      // High graphics is for a gaming computer on the site: without these it wears the Medium photos
const copy = (from, to, keep) => { fs.mkdirSync(path.join(OUT, to), { recursive: true }); for (const f of fs.readdirSync(path.join(ART, from))) if (keep(f)) fs.copyFileSync(path.join(ART, from, f), path.join(OUT, to, f)); };
if (HIGH && process.env.ONLY) {      // a few places are enough to judge it by: ONLY=t9,k6 leaves the others out, and off the map
  const keep = new Set(process.env.ONLY.split(",")), file = path.join(OUT, "data/catalog.json"), cat = JSON.parse(fs.readFileSync(file, "utf8"));
  for (const t of cat.trails) if (!keep.has(t.id)) { t.built = null; fs.rmSync(path.join(OUT, "data", t.id), { recursive: true, force: true }); }
  fs.writeFileSync(file, JSON.stringify(cat));
}
copy("trails", "art/trails", f => /^t\d+\.webp$/.test(f));
copy("gear/prints", "art/gear/prints", f => f.endsWith(".webp"));
copy("rigs", "art/rigs", f => /-print\.webp$/.test(f) || f === "wrangler-392.webp" || f === "bronco-raptor.webp");
for (const d of ["art/rigs", "art/gear", "art/trails"]) if (fs.existsSync(path.join(SRC, d))) fs.cpSync(path.join(SRC, d), path.join(OUT, d), { recursive: true });   // rigs that are only in this game
// An artifact holds at most 512 files, so each trail's files are bundled: one for the far and middle ground and the
// colour picture, then one per four stretches of near ground. meta.json says where each file sits (js/game.js, reader).
for (const t of fs.readdirSync(path.join(OUT, "data"))) {
  const d = path.join(OUT, "data", t); if (!fs.statSync(d).isDirectory()) continue;
  const meta = JSON.parse(fs.readFileSync(path.join(d, "meta.json"), "utf8")), map = {};
  const names = fs.readdirSync(d).filter(f => f !== "meta.json").sort(), groups = {};
  for (const f of names) { const m = /^(near|surf)-(\d+)\./.exec(f); const g = m ? "n" + String(Math.floor(+m[2] / 4)).padStart(2, "0") : "base"; (groups[g] = groups[g] || []).push(f); }
  for (const g in groups) {
    const head = Buffer.from("RHBUNDLE"), parts = [head]; let off = head.length;   // a name first, so no host takes a bundle for the picture it starts with
    for (const f of groups[g]) { const b = fs.readFileSync(path.join(d, f)); map[f] = [g + ".bin", off, b.length]; off += b.length; parts.push(b); fs.rmSync(path.join(d, f)); }
    fs.writeFileSync(path.join(d, g + ".bin"), Buffer.concat(parts));
  }
  meta.bundles = map; fs.writeFileSync(path.join(d, "meta.json"), JSON.stringify(meta));
}
const html = fs.readFileSync(path.join(SRC, "index.html"), "utf8").replace('<script type="module" src="js/app.js"></script>', '<script>window.RH_ART = "art/"; window.RH_STANDALONE = true;' + (HIGH ? " window.RH_HIGH = true;" : "") + '</script>\n    <script type="module" src="js/app.js"></script>')
  .replace(/^ *<link rel="(manifest|apple-touch-icon|icon)"[^\n]*\n/gm, "");      // the home screen files stay with the site copy
fs.writeFileSync(path.join(OUT, "index.html"), html);
if (HIGH) fs.writeFileSync(path.join(OUT, "index.html"), html.replace(/<title>[^<]*<\/title>/, "<title>Rig Hero High graphics test</title>"));
const files = [];
(function walk(d) { for (const f of fs.readdirSync(d).sort()) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else files.push({ as: path.relative(OUT, p).split(path.sep).join("/"), path: p, size: fs.statSync(p).size }); } })(OUT);
// index.html and the code go first, so the first publish is already a working page
files.sort((a, b) => (a.as.startsWith("data/t") ? 1 : 0) - (b.as.startsWith("data/t") ? 1 : 0));
const chunks = [[]]; let n = 0, bytes = 0;
for (const f of files) { if (n >= 250 || bytes + f.size > 56e6) { chunks.push([]); n = 0; bytes = 0; } chunks[chunks.length - 1].push({ as: f.as, path: f.path }); n++; bytes += f.size; }
chunks.forEach((c, i) => fs.writeFileSync(path.join(OUT, "..", `rh-publish-${i + 1}.json`), JSON.stringify(c)));
console.log(`${files.length} files, ${(files.reduce((a, f) => a + f.size, 0) / 1e6).toFixed(0)} MB, ${chunks.length} publish call(s): ${chunks.map(c => c.length).join(", ")} files`);
