// node tools/rig-hero/artifact.mjs [out dir] : lay out the phone copy of Rig Hero (a claude.ai artifact, no server).
// Copies the game and the Mud, Steel, and Glory art it shows, points the page at that art, and writes
// publish-N.json: the file lists to publish, each under the per-call limits (250 files, 56 MB).
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";
import { pack } from "./pack.mjs";
import { addReader, grid } from "./grid.mjs";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SRC = path.join(ROOT, "client/games/rig-hero"), ART = path.join(ROOT, "client/games/mud-steel-glory/assets");
const OUT = path.resolve(process.argv[2] || path.join(ROOT, "../rh-artifact"));
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
for (const d of ["css", "js", "vendor", "models", "textures", "sounds", "data"]) if (fs.existsSync(path.join(SRC, d))) fs.cpSync(path.join(SRC, d), path.join(OUT, d), { recursive: true });
// An artifact takes no .m4a, so the sounds go in as .mp3 (needs ffmpeg) and the script that loads them asks for that.
// The loops carry 0.1 s of themselves at both ends, which covers the silence an mp3 decoder may add in front.
const RATE = f => f === "trail.m4a" ? "160k" : !f.startsWith("map-") ? "112k" : /birds|jungle/.test(f) ? "32k" : "24k";      // the maps' soft sounds are 24 kHz, one channel and dull: little is lost, and there is little room (256 MiB)
if (fs.existsSync(path.join(OUT, "sounds"))) {
  for (const f of fs.readdirSync(path.join(OUT, "sounds"))) if (f.endsWith(".m4a")) { const p = path.join(OUT, "sounds", f); execFileSync("ffmpeg", ["-v", "error", "-y", "-i", p, "-map_metadata", "-1", "-c:a", "libmp3lame", "-b:a", RATE(f), p.replace(/m4a$/, "mp3")]); fs.rmSync(p); }
  for (const f of ["metal-sound.js", "music.js", "ambience.js", "bill-sound.js", "gun-sound.js"]) { const js = path.join(OUT, "js", f), was = fs.readFileSync(js, "utf8"), now = was.replace(/\.m4a(\?v=\w+)?"/, '.mp3$1"'); if (now === was) throw new Error("js/" + f + " no longer loads .m4a files: look at how the sounds are packed"); fs.writeFileSync(js, now); }      // (index.html loads one too: further down)
}
// An artifact holds at most 256 MiB, and the big models are not packed inside: those go in gzipped (54 MB becomes about 20),
// under the same name, behind eight letters that say so. The scripts that read them open them again. So do the plants of High.
{
  const open = `(b => new TextDecoder().decode(new Uint8Array(b, 0, Math.min(8, b.byteLength))) === "RHPACKED" ? new Response(new Blob([new Uint8Array(b, 8)]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer() : b)`;
  for (const [f, read, now] of [["rig-model.js", "  p = steady(url);\n", `  p = steady(url).then${open};\n`], ["wrangler.js", "parseAsync(await res.arrayBuffer(), ", `parseAsync(await ${open}(await res.arrayBuffer()), `], ["plants-high.js", 'fetch(at("plants.bin")).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })', `fetch(at("plants.bin")).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then${open}`]]) {
    const js = path.join(OUT, "js", f), was = fs.readFileSync(js, "utf8"); if (was.split(read).length !== 2) throw new Error("js/" + f + " no longer reads a model as it did: look at how the packed ones are opened"); fs.writeFileSync(js, was.replace(read, () => now));
  }
  { const f = path.join(OUT, "textures/high/plants.bin"); fs.writeFileSync(f, Buffer.concat([Buffer.from("RHPACKED"), gzipSync(fs.readFileSync(f), { level: 9 })])); }
  const { RIG } = await import(new URL("../../client/games/rig-hero/js/rigs.js", import.meta.url)), models = path.join(OUT, "models");
  for (const f of fs.readdirSync(models)) if (/-(close|distant)\.glb$/.test(f) || RIG[f.slice(0, -4)] && f.endsWith(".glb")) { const b = fs.readFileSync(path.join(models, f)), z = gzipSync(b, { level: 9 }); if (z.length < b.length * 0.9) fs.writeFileSync(path.join(models, f), Buffer.concat([Buffer.from("RHPACKED"), z])); }
}
const HIGH = process.env.HIGH === "1";      // a copy for trying High out on a gaming computer: published as its own artifact, never over the phone copy
const copy = (from, to, keep) => { fs.mkdirSync(path.join(OUT, to), { recursive: true }); for (const f of fs.readdirSync(path.join(ART, from))) if (keep(f)) fs.copyFileSync(path.join(ART, from, f), path.join(OUT, to, f)); };
if (HIGH && process.env.ONLY) {      // a few places are enough to judge it by: ONLY=t9,k6 leaves the others out, and off the map
  const keep = new Set(process.env.ONLY.split(",")), file = path.join(OUT, "data/catalog.json"), cat = JSON.parse(fs.readFileSync(file, "utf8"));
  for (const t of cat.trails) if (!keep.has(t.id)) { t.built = null; fs.rmSync(path.join(OUT, "data", t.id), { recursive: true, force: true }); }
  fs.writeFileSync(file, JSON.stringify(cat));
}
copy("trails", "art/trails", f => /^t\d+\.webp$/.test(f));
for (const f of ["posters.webp", "posters.json"]) { fs.mkdirSync(path.join(OUT, "art"), { recursive: true }); fs.copyFileSync(path.join(SRC, "art", f), path.join(OUT, "art", f)); }      // the fight posters (js/bill-view.js)
for (const d of ["art/rigs", "art/gear", "art/trails", "art/map", "art/land"]) if (fs.existsSync(path.join(SRC, d))) fs.cpSync(path.join(SRC, d), path.join(OUT, d), { recursive: true });   // rigs that are only in this game
// An artifact holds at most 512 files, so each trail's files are bundled: one for the far and middle ground and the
// colour picture, then one per nine stretches of near ground. meta.json says where each file sits (js/game.js, reader).
// The heights and grounds in them are packed tighter on the way, to the bit the same (grid.mjs): 167 MB becomes about 110.
const png = path.join(OUT, "js/png.js"); fs.writeFileSync(png, addReader(fs.readFileSync(png, "utf8"))); const { decodePNG } = await import(pathToFileURL(png).href);
for (const t of fs.readdirSync(path.join(OUT, "data"))) {
  const d = path.join(OUT, "data", t); if (!fs.statSync(d).isDirectory()) continue;
  const pics = fs.readdirSync(d).filter(f => f.endsWith(".png")); for (let i = 0; i < pics.length; i += 6) await Promise.all(pics.slice(i, i + 6).map(async f => fs.writeFileSync(path.join(d, f), await grid(fs.readFileSync(path.join(d, f)), decodePNG))));
  const meta = JSON.parse(fs.readFileSync(path.join(d, "meta.json"), "utf8")), map = {};
  const names = fs.readdirSync(d).filter(f => f !== "meta.json").sort(), groups = {}, per = names.filter(f => f.startsWith("near-")).length > 24 ? 12 : 9;      // (Antarctica alone has 119 stretches)
  for (const f of names) { const m = /^(near|surf)-(\d+)\./.exec(f); const g = f === "city.json" ? "city" : m ? "n" + String(Math.floor(+m[2] / per)).padStart(2, "0") : "base"; (groups[g] = groups[g] || []).push(f); }
  // a last file of hardly anything goes with the one before it: every file counts (512 at most), and it is no heavier to fetch
  { const near = Object.keys(groups).filter(g => /^n\d/.test(g)).sort(), last = near.pop(), size = g => groups[g].reduce((n, f) => n + fs.statSync(path.join(d, f)).size, 0); if (near.length && size(last) < 650e3) { groups[near.at(-1)].push(...groups[last]); delete groups[last]; } }
  // a city's streets and houses are words and numbers: gzipped, a quarter of the size to keep and to fetch (js/game.js and the heist menu's map open it again)
  if (groups.city) { const f = path.join(d, "city.json"); fs.writeFileSync(path.join(d, "city.bin"), Buffer.concat([Buffer.from("RHPACKED"), gzipSync(fs.readFileSync(f), { level: 9 })])); fs.rmSync(f); delete groups.city; }
  for (const g in groups) {
    const head = Buffer.from("RHBUNDLE"), parts = [head]; let off = head.length;   // a name first, so no host takes a bundle for the picture it starts with
    for (const f of groups[g]) { const b = fs.readFileSync(path.join(d, f)); map[f] = [g + ".bin", off, b.length]; off += b.length; parts.push(b); fs.rmSync(path.join(d, f)); }
    fs.writeFileSync(path.join(d, g + ".bin"), Buffer.concat(parts));
  }
  meta.bundles = map; fs.rmSync(path.join(d, "meta.json")); fs.writeFileSync(path.join(d, "meta.bin"), Buffer.concat([Buffer.from("RHPACKED"), gzipSync(JSON.stringify(meta), { level: 9 })]));      // (gzipped too, for the room: 6 MB becomes 2)
}
{
  const js = path.join(OUT, "js/game.js"), was = fs.readFileSync(js, "utf8"), read = 'steadyJson(dir + "meta.json")'; if (was.split(read).length !== 3 || was.split("meta.json").length !== 3) throw new Error("js/game.js no longer reads meta.json as it did: look at how the packed ones are opened");
  const one = "const get = async f => { ", streets = `if (f === "city.json") return new Uint8Array(await new Response(new Blob([new Uint8Array(await steady(dir + "city.bin"), 8)]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer()); `; if (was.split(one).length !== 2) throw new Error("js/game.js no longer has the reader it had: look at how the packed city.json is opened");
  fs.writeFileSync(js, was.replace(one, () => one + streets).replaceAll(read, () => 'steady(dir + "meta.bin").then(b => new Response(new Blob([new Uint8Array(b, 8)]).stream().pipeThrough(new DecompressionStream("gzip"))).json())'));
  // the heist menu's map reads a city's streets by themselves: they have a file of their own, gzipped after its eight letters
  const menu = path.join(OUT, "js/heist-menu.js"), had = fs.readFileSync(menu, "utf8"), town = 'steadyJson(new URL(id + "/city.json", HERE).href)'; if (had.split(town).length !== 2) throw new Error("js/heist-menu.js no longer reads city.json as it did: look at how the bundled one is opened");
  fs.writeFileSync(menu, had.replace('import { steadyJson }', 'import { steady }').replace(town, () => 'steady(new URL(id + "/city.bin", HERE).href).then(b => new Response(new Blob([new Uint8Array(b, 8)]).stream().pipeThrough(new DecompressionStream("gzip"))).json())'));
}
// The little landscapes under the menu's places (js/land.js) go eight to a file, for the same reason.
{
  const d = path.join(OUT, "art/land"), js = path.join(OUT, "js/land.js"), at = {}, was = fs.readFileSync(js, "utf8"), read = /async function bytes\(id\) \{.*\}\n/; if (!read.test(was)) throw new Error("js/land.js no longer reads its files as it did: look at how the bundled ones are opened");
  fs.readdirSync(d).filter(f => f.endsWith(".bin")).sort().forEach((f, i, all) => { if (i % 8) return; const name = "lands-" + i / 8 + ".bin", parts = [Buffer.from("RHBUNDLE")]; let off = 8; for (const q of all.slice(i, i + 8)) { const b = fs.readFileSync(path.join(d, q)); at[q.slice(0, -4)] = [name, off, b.length]; off += b.length; parts.push(b); fs.rmSync(path.join(d, q)); } fs.writeFileSync(path.join(d, name), Buffer.concat(parts)); });
  fs.writeFileSync(js, was.replace(read, () => `const AT = ${JSON.stringify(at)}, packs = new Map();
async function bytes(id) { const [f, off, n] = AT[id]; let p = packs.get(f); if (!p) { p = steady(new URL(f, HERE).href); packs.set(f, p); p.catch(() => packs.delete(f)); } return new Uint8Array(await p).slice(off, off + n); }
`));
}
await pack(OUT);
const html = fs.readFileSync(path.join(SRC, "index.html"), "utf8").replace('<script type="module" src="js/app.js"', '<script>window.RH_ART = "art/"; window.RH_STANDALONE = true;' + (HIGH ? " window.RH_HIGH = true;" : "") + '</script>\n    <script type="module" src="js/app.js"')
  .replace(/^ *<link rel="(manifest|apple-touch-icon|icon)"[^\n]*\n/gm, "");      // the home screen files stay with the site copy
fs.writeFileSync(path.join(OUT, "index.html"), html);
if (HIGH) fs.writeFileSync(path.join(OUT, "index.html"), html.replace(/<title>[^<]*<\/title>/, "<title>Rig Hero High graphics test</title>"));
const files = [];
{      // the opening's picture goes along, its clip in the page itself, and the libraries' licences in one file
  const V = path.join(OUT, "vendor"), L = fs.readdirSync(V).filter(f => f.endsWith(".LICENSE")).sort(); fs.writeFileSync(path.join(V, "LICENSES.txt"), L.map(f => "==== " + f.replace(".LICENSE", "") + "\n\n" + fs.readFileSync(path.join(V, f), "utf8")).join("\n\n")); for (const f of L) fs.rmSync(path.join(V, f));
  const page = path.join(OUT, "index.html"), sound = "sounds/opening.m4a", html = fs.readFileSync(page, "utf8"), was = html.replace(/sounds\/opening\.m4a(\?v=\w+)?/, sound.replace("m4a", "mp3"));
  if (was === html || !html.includes('"art/opening.webp"')) throw new Error("index.html no longer asks for art/opening.webp and " + sound); fs.copyFileSync(path.join(SRC, "art/opening.webp"), path.join(OUT, "art/opening.webp")); const clip = '"art/exhaust.mp4"', film = was.replace(clip, () => 'URL.createObjectURL(new Blob([Uint8Array.from(atob("' + fs.readFileSync(path.join(SRC, "art/exhaust.mp4")).toString("base64") + '"), c => c.charCodeAt(0))], { type: "video/mp4" }))');      // (the exhaust clip too, as a blob: iPhones do not play a video out of a data: address)
  if (film === was) throw new Error("index.html no longer asks for art/exhaust.mp4: look at how the opening's clip is packed"); fs.writeFileSync(page, film);
}
(function walk(d) { for (const f of fs.readdirSync(d).sort()) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else files.push({ as: path.relative(OUT, p).split(path.sep).join("/"), path: p, size: fs.statSync(p).size }); } })(OUT);
// index.html and the code go first, so the first publish is already a working page
files.sort((a, b) => (a.as.startsWith("data/t") ? 1 : 0) - (b.as.startsWith("data/t") ? 1 : 0));
const chunks = [[]]; let n = 0, bytes = 0;
for (const f of files) { if (n >= 250 || bytes + f.size > 56e6) { chunks.push([]); n = 0; bytes = 0; } chunks[chunks.length - 1].push({ as: f.as, path: f.path }); n++; bytes += f.size; }
chunks.forEach((c, i) => fs.writeFileSync(path.join(OUT, "..", `rh-publish-${i + 1}.json`), JSON.stringify(c)));
console.log(`${files.length} files, ${(files.reduce((a, f) => a + f.size, 0) / 1e6).toFixed(0)} MB, ${chunks.length} publish call(s): ${chunks.map(c => c.length).join(", ")} files`);
