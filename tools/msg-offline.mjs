// Builds client/games/mud-steel-glory/sw.js from sw.src.js with the list of files to keep offline.
// Run from the repo root: node tools/msg-offline.mjs   (tests/smoke.mjs fails if sw.js is stale)
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
const dir = path.resolve("client/games/mud-steel-glory");
const files = ["./"];
const hash = crypto.createHash("sha1");
function walk(rel) {
  for (const name of fs.readdirSync(path.join(dir, rel)).sort()) {
    const r = rel ? rel + "/" + name : name, full = path.join(dir, r);
    if (fs.statSync(full).isDirectory()) { if (!["tests"].includes(r)) walk(r); continue; }
    if (/^(sw\.js|sw\.src\.js)$/.test(r) || !/\.(html|js|css|webp|png|svg|webmanifest)$/.test(r)) continue;
    if (r !== "index.html") files.push("./" + r);
    hash.update(r); hash.update(fs.readFileSync(full));
  }
}
walk("");
const src = fs.readFileSync(path.join(dir, "sw.src.js"), "utf8");
hash.update(src);
const out = src.replace("__VERSION__", hash.digest("hex").slice(0, 12)).replace("__FILES__", JSON.stringify(files));
const target = path.join(dir, "sw.js");
const check = process.argv.includes("--check");
if (check) { const cur = fs.existsSync(target) ? fs.readFileSync(target, "utf8") : ""; if (cur !== out) { console.error("sw.js is stale: run node tools/msg-offline.mjs"); process.exit(1); } console.log("sw.js up to date (" + files.length + " files)"); }
else { fs.writeFileSync(target, out); console.log("wrote sw.js with " + files.length + " files"); }
