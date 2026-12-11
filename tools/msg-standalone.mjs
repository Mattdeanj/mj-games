// Build a standalone copy of Mud, Steel, and Glory that runs without the MJ Games server
// (solo vs the computer and pass and play; no online rooms, no service worker).
// Usage: node tools/msg-standalone.mjs [outDir]   (default /tmp/msg-standalone)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = path.join(repo, "client/games/mud-steel-glory");
const out = path.resolve(process.argv[2] || "/tmp/msg-standalone");
fs.rmSync(out, { recursive: true, force: true });
for (const dir of ["css", "js", "assets"]) fs.cpSync(path.join(src, dir), path.join(out, dir), { recursive: true });

let html = fs.readFileSync(path.join(src, "index.html"), "utf8");
const cut = (re, what) => { if (!re.test(html)) throw new Error("standalone: couldn't find " + what); html = html.replace(re, ""); };
cut(/\s*<link rel="apple-touch-icon"[^>]*>/, "apple-touch-icon");
cut(/\s*<link rel="manifest"[^>]*>/, "manifest");
// MSG_TABS_HOME=<href>: keep the MJ Games tabs, with Naval Warfare's tab pointing there
// (tools/artifact-build.mjs puts both games in one offline copy). Otherwise drop the tabs.
const tabsHome = process.env.MSG_TABS_HOME;
if (tabsHome) {
  if (!html.includes('href="../../../"')) throw new Error("standalone: couldn't find the Naval Warfare tab");
  html = html.replaceAll('href="../../../"', `href="${tabsHome}"`);
  html = html.replace('<a class="mj-tab" href="./"', '<a class="mj-tab" href="index.html"');
} else cut(/\s*<div class="mj-tabs">[\s\S]*?<\/div>/, "MJ Games tabs");
cut(/\s*<button class="key" id="btn-online">Play online<\/button>/, "online button");
// ui.js wires the online button; give it a hidden stand-in, and never register the service worker.
html = html.replace("<script src=\"js/ui.js\"></script>",
  "<button id=\"btn-online\" hidden></button>\n    <script>window.MSG_STANDALONE = true;</script>\n    <script src=\"js/ui.js\"></script>");
fs.writeFileSync(path.join(out, "index.html"), html);

const files = [];
(function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else files.push(path.relative(out, p)); } })(out);
console.log(`Standalone build: ${out} (${files.length} files)`);
