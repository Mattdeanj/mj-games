// Write the drawn rigs (client/games/mud-steel-glory/js/rigs.js) to assets/rigs/<id>.svg.
// Usage: node tools/msg-rigs.mjs [--sheet out.html]  (--sheet also writes a contact sheet to review)
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const game = path.join(repo, "client/games/mud-steel-glory");
const R = require(path.join(game, "js/rigs.js"));
const D = require(path.join(game, "js/data.js"));
const dir = path.join(game, "assets/rigs");
fs.mkdirSync(dir, { recursive: true });
for (const r of D.rigs) fs.writeFileSync(path.join(dir, r.id + ".svg"), R.svg(r.id));
console.log(`Wrote ${D.rigs.length} rigs to ${path.relative(repo, dir)}`);
const i = process.argv.indexOf("--sheet");
if (i > 0) {
  const html = `<!doctype html><body style="margin:0;background:#000;display:grid;grid-template-columns:repeat(4,320px);gap:6px;padding:6px;font:12px sans-serif;color:#ccc">` +
    D.rigs.map((r) => `<div>${R.svg(r.id)}<div>${r.name}</div></div>`).join("") + `</body>`;
  fs.writeFileSync(process.argv[i + 1], html);
}
